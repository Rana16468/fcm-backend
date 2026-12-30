import { Payment, PaymentStatus, SubscriptionStatus, SubscriptionUser } from "@prisma/client";
import catchError from "../../errors/catchError";
import { prisma } from "../../../prisma";
import config from "../../config";
import sendBrevoEmail from "../../utils/email/sendBrevoEmail";
import adminPaymentVerifyTemplate from "../../utils/templates/adminPaymentVerify/adminPaymentVerifyTemplate";
import userPaymentReceivedTemplate from "../../utils/templates/userPaymentReceived/userPaymentReceivedTemplate";
import AppError from "../../errors/AppError";
import status from "http-status";
import { addCalendarMonthsExact, getMonthsDiff } from "../../utils/email/commonFun";
import { AdminReviewAction, BOOLEAN_FILTER_KEYS, FakeRollbackSummary, PAYMENT_FILTER_FIELDS, PAYMENT_SEARCH_FIELDS, PAYMENT_SORT_FIELDS } from "./payment.constant";
import { meta, QueryBuilder, QueryParams } from "../../builder/QueryBuilder";

type TAddSubscriptionPayload = Partial<SubscriptionUser> & {
    userId: string;
    durationDays?: number;
};

const THIRTY_MINUTES_MS = 30 * 60 * 1000;

const paymentRecordedIntoDb = async (
    userId: string,
    payload: TAddSubscriptionPayload & Payment
) => {
    try {
        const now = new Date();
        const normalizedTxId = payload.txId?.trim();

        if (!normalizedTxId) {
            const err: any = new Error("Transaction ID (txId) is required.");
            err.statusCode = 400;
            throw err;
        }

        const activeSubscription = await prisma.subscriptionUser.findFirst({
            where: {
                userId,
                isActive: true,
                isDeleted: false,
                endOn: { gt: now },
            },
            orderBy: { endOn: "desc" },
            select: {
                id: true,
                status: true,
                startOn: true,
                endOn: true,
                isActive: true,
            },
        });

        // ২. গত ৩০ মিনিটের কুলডাউন চেক
        const thirtyMinutesAgo = new Date(now.getTime() - THIRTY_MINUTES_MS);

        const recentPayment = await prisma.payment.findFirst({
            where: {
                userId,
                createdAt: {
                    gte: thirtyMinutesAgo,
                },
            },
            orderBy: {
                createdAt: "desc",
            },
            select: {
                id: true,
                txId: true,
                paymentStatus: true,
                createdAt: true,
            },
        });

        if (recentPayment) {
            const nextAllowedAt = new Date(
                recentPayment.createdAt.getTime() + THIRTY_MINUTES_MS
            );
            const remainingMs = Math.max(0, nextAllowedAt.getTime() - now.getTime());
            const remainingMinutes = Math.ceil(remainingMs / (60 * 1000));

            const err: any = new Error(
                `You have already submitted a payment request. It is under verification. Please try again after ${remainingMinutes} minute(s).`
            );
            err.statusCode = 429;
            throw err;
        }

        // ৩. ইউজার তথ্য ও সাবস্ক্রিপশনের মেয়াদ হিসাব
        const userInfo = await prisma.user.findFirst({
            where: {
                id: userId,
                isDeleted: false,
            },
            select: {
                name: true,
                email: true,
                phone: true,
                businessProfiles: {
                    select: {
                        businessName: true,
                    },
                },
            },
        });

        if (!userInfo) {
            const err: any = new Error("User not found.");
            err.statusCode = 404;
            throw err;
        }

        const calculatedStartOn =
            activeSubscription && activeSubscription.endOn > now
                ? new Date(activeSubscription.endOn)
                : payload.startOn
                    ? new Date(payload.startOn)
                    : now;

        const durationDays = payload.durationDays ?? 30;
        const calculatedEndOn = payload.endOn
            ? activeSubscription && activeSubscription.endOn > now
                ? new Date(
                    calculatedStartOn.getTime() +
                    (new Date(payload.endOn).getTime() -
                        new Date(payload.startOn ?? now).getTime())
                )
                : new Date(payload.endOn)
            : new Date(
                calculatedStartOn.getTime() + durationDays * 24 * 60 * 60 * 1000
            );

        // ৪. ধাপ-১: ডাটাবেস ট্রানজ্যাকশন (Payment + DraftSubscriptionUser একসাথে)
        // এখানে কোনো ইস্যু হলে সাথে সাথে রোলব্যাক হবে এবং নিচের ইমেইল ব্লকে যাবেই না
        const { paymentResult, draftSubscription } = await prisma.$transaction(
            async (tx) => {
                const createdPayment = await tx.payment.create({
                    data: {
                        paymentMethod: payload.paymentMethod,
                        paymentStatus: payload.paymentStatus ?? "unpaid",
                        txId: normalizedTxId,
                        userId,
                        amount: payload.amount,
                    },
                });

                const createdDraft = await tx.draftSubscriptionUser.create({
                    data: {
                        userId,
                        status: payload.status ?? "paid",
                        startOn: calculatedStartOn,
                        endOn: calculatedEndOn,
                        paymantId: createdPayment.id,
                    },
                });

                return {
                    paymentResult: createdPayment,
                    draftSubscription: createdDraft,
                };
            }
        );

        // ৫. ধাপ-২: ডাটাবেস ট্রানজ্যাকশন সফল হওয়ার পর ইমেইল পাঠানো
        // ইমেইল ফেইল করলে ডাটাবেসের রেকর্ডগুলো রোলব্যাক করে পুরো সিস্টেম আটকে দেওয়া হবে
        const adminEmail = config.admin_email;
        const clientUrl = config.client_url || "http://localhost:5173";

        const verifyUrl = `${clientUrl}/payment?userId=${encodeURIComponent(
            userId
        )}&paymantId=${encodeURIComponent(paymentResult.id)}`;

        const rawBusiness = userInfo?.businessProfiles as
            | { businessName?: string }
            | Array<{ businessName?: string }>
            | null
            | undefined;

        const businessName = Array.isArray(rawBusiness)
            ? rawBusiness[0]?.businessName || "N/A"
            : rawBusiness?.businessName || "N/A";

        try {
            // প্রথমে অ্যাডমিনকে ভেরিফিকেশন ইমেইল পাঠানো
            if (adminEmail) {
                const adminMail = adminPaymentVerifyTemplate({
                    userId,
                    userName: userInfo?.name || "Unknown User",
                    userEmail: userInfo?.email,
                    userPhone: userInfo?.phone,
                    businessName,
                    amount: payload.amount,
                    txId: paymentResult.txId,
                    paymentMethod: paymentResult.paymentMethod,
                    verifyUrl,
                });

                await sendBrevoEmail({
                    toEmail: adminEmail,
                    toName: "Admin",
                    subject: adminMail.subject,
                    htmlContent: adminMail.htmlContent,
                    textContent: adminMail.textContent,
                });
            }

            // এরপর ইউজারকে কনফার্মেশন ইমেইল পাঠানো
            if (userInfo?.email) {
                const userMail = userPaymentReceivedTemplate({
                    userName: userInfo.name || "Customer",
                    businessName,
                    amount: payload.amount,
                    txId: paymentResult.txId,
                    paymentMethod: paymentResult.paymentMethod,
                });

                await sendBrevoEmail({
                    toEmail: userInfo.email,
                    toName: userInfo.name || undefined,
                    subject: userMail.subject,
                    htmlContent: userMail.htmlContent,
                    textContent: userMail.textContent,
                });
            }
        } catch (emailError) {
            await prisma.$transaction(async (tx) => {
                await tx.draftSubscriptionUser.deleteMany({
                    where: { paymantId: paymentResult.id },
                });
                await tx.payment.deleteMany({
                    where: { id: paymentResult.id },
                });
            });

            throw emailError;
        }

        return {
            isRenewal: Boolean(activeSubscription),
            message: "pleaase  checked your email",
            verifyUrl,
        };
    } catch (error) {
        throw catchError(error);
    }
};


const checkedServerIpAddress = async () => {

    try {
        const response = await fetch(config.ip_address as string);
        const data = await response.json();
        return data.ip
    }
    catch (error) {
        throw catchError(error);
    }
}



const getLatestPaymentStatusFromDb = async (userId: string) => {
    const THIRTY_MINUTES_MSS = 30 * 60 * 1000;
    try {
        const latestPayment = await prisma.payment.findFirst({
            where: { userId },
            orderBy: { createdAt: "desc" },
            select: {
                isPayAuthorized: true,
                paymentStatus: true,
                createdAt: true
            }
        });

        if (!latestPayment) {
            return { isBlocked: false, remainingSeconds: 0, latestPayment: null };
        }

        const remainingMs =
            latestPayment.createdAt.getTime() + THIRTY_MINUTES_MSS - Date.now();
        const isBlocked = remainingMs > 0;

        return {
            isBlocked,
            remainingSeconds: isBlocked ? Math.ceil(remainingMs / 1000) : 0,
            latestPayment,
        };
    } catch (error) {
        throw catchError(error);
    }
};



const verifySubscriptionPaymentIntoDb = async (paymantId: string, userId: string) => {
    try {
        const draftSub = await prisma.draftSubscriptionUser.findFirst({
            where: {
                paymantId,
                userId,
                isDeleted: false,
            },
            select: {
                id: true,
                userId: true,
                startOn: true,
                endOn: true,
            },
        });

        if (!draftSub) {
            throw new AppError(status.NOT_FOUND, "Draft subscription not found");
        }

        const draftStart = new Date(draftSub.startOn);
        const draftEnd = new Date(draftSub.endOn);
        const purchasedMonths = getMonthsDiff(draftStart, draftEnd);
        const baseMonthEnd = addCalendarMonthsExact(draftStart, purchasedMonths);
        const extraDraftMs = Math.max(0, draftEnd.getTime() - baseMonthEnd.getTime());

        const result = await prisma.$transaction(async (tx) => {
            const now = new Date();

            const updatedPayment = await tx.payment.update({
                where: {
                    id: paymantId,
                    userId: draftSub.userId,
                },
                data: {
                    isPayAuthorized: true,
                    paymentStatus: PaymentStatus.paid,
                },
                select: {
                    id: true,
                    amount: true,
                    paymentStatus: true,
                    isPayAuthorized: true,
                },
            });

            const existingSub = await tx.subscriptionUser.findFirst({
                where: { userId: draftSub.userId },
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    startOn: true,
                    endOn: true,
                },
            });

            const existingStartDate = existingSub ? new Date(existingSub.startOn) : null;
            const existingEndMs = existingSub ? new Date(existingSub.endOn).getTime() : 0;
            const nowMs = now.getTime();
            const hasActiveSubscription = Boolean(existingSub && existingEndMs > nowMs);

            const finalStartOn =
                hasActiveSubscription && existingStartDate ? existingStartDate : now;


            const endBaseDate = hasActiveSubscription
                ? new Date(existingEndMs)
                : now;

            const endAfterMonths = addCalendarMonthsExact(
                endBaseDate,
                purchasedMonths
            );
            const finalEndOn = new Date(endAfterMonths.getTime() + extraDraftMs);

            const totalMonths = Math.max(1, getMonthsDiff(finalStartOn, finalEndOn));

            const subscriptionPayload = {
                amount: updatedPayment.amount,
                month: totalMonths,
                isActive: true,
                status: SubscriptionStatus.paid,
                startOn: finalStartOn,
                endOn: finalEndOn,
                isDeleted: false,
            };

            const subscriptionUser = existingSub
                ? await tx.subscriptionUser.update({
                    where: { id: existingSub.id },
                    data: subscriptionPayload,
                })
                : await tx.subscriptionUser.create({
                    data: {
                        userId: draftSub.userId,
                        ...subscriptionPayload,
                    },
                });

            await tx.draftSubscriptionUser.delete({
                where: { id: draftSub.id },
            });

            return {
                message: "Payment Verification Completed",
                months: totalMonths,
                startOn: finalStartOn,
                endOn: finalEndOn,
            };
        });

        return result;
    } catch (error) {
        throw catchError(error);
    }
};




const reviewAutoPaymentByAdminIntoDb = async (
    paymentId: string,
    action: AdminReviewAction
) => {
    try {
        const payment = await prisma.payment.findUnique({
            where: { id: paymentId },
            select: {
                id: true,
                userId: true,
                amount: true,
                paymentStatus: true,
                isPayAuthorized: true,
                isPayAutoAccepted: true,
                isDeleted: true,
            },
        });

        if (!payment || payment.isDeleted) {
            throw new AppError(status.NOT_FOUND, "Payment record not found");
        }

        const result = await prisma.$transaction(async (tx) => {
            const existingSub = await tx.subscriptionUser.findFirst({
                where: { userId: payment.userId },
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    startOn: true,
                    endOn: true,
                },
            });

            // ১. APPROVE: এই পেমেন্টটি রাখা হবে, বাকি আন-অথরাইজড/ফেক পেমেন্টের হিসাব DB এগ্রিগেশনে বের করে হার্ড ডিলিট
            if (action === "approve") {
                const approvedPayment = await tx.payment.update({
                    where: { id: payment.id },
                    data: {
                        paymentStatus: PaymentStatus.paid,
                        isPayAuthorized: true,
                        isPayAutoAccepted: false,
                    },
                    select: {
                        id: true,
                        userId: true,
                        amount: true,
                        paymentStatus: true,
                        isPayAuthorized: true,
                        isPayAutoAccepted: true,
                    },
                });

                const fakeSummaryRaw = (await prisma.payment.aggregateRaw({
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$userId", { $toObjectId: payment.userId }] },
                                        { $ne: ["$_id", { $toObjectId: payment.id }] },
                                        { $eq: ["$isPayAuthorized", false] },
                                    ],
                                },
                            },
                        },
                        {
                            $lookup: {
                                from: "draf_subscription_users",
                                let: {
                                    payId: "$_id",
                                    uid: "$userId",
                                    autoAccepted: "$isPayAutoAccepted",
                                },
                                pipeline: [
                                    {
                                        $match: {
                                            $expr: {
                                                $and: [
                                                    { $eq: ["$paymantId", "$$payId"] },
                                                    { $eq: ["$userId", "$$uid"] },
                                                    { $eq: ["$$autoAccepted", true] },
                                                ],
                                            },
                                        },
                                    },
                                    {
                                        $project: {
                                            durationMs: {
                                                $max: [
                                                    0,
                                                    { $subtract: ["$endOn", "$startOn"] },
                                                ],
                                            },
                                        },
                                    },
                                ],
                                as: "autoDrafts",
                            },
                        },
                        {
                            $addFields: {
                                paymentAddedMs: { $sum: "$autoDrafts.durationMs" },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                totalFakeAddedMs: { $sum: "$paymentAddedMs" },
                                fakePaymentIds: { $push: { $toString: "$_id" } },
                            },
                        },
                    ],
                })) as unknown as FakeRollbackSummary[];

                const summary = fakeSummaryRaw[0] ?? {
                    totalFakeAddedMs: 0,
                    fakePaymentIds: [],
                };

                if (summary.totalFakeAddedMs > 0 && existingSub) {
                    const currentEndMs = new Date(existingSub.endOn).getTime();
                    const rolledBackEndDate = new Date(
                        Math.max(
                            new Date(existingSub.startOn).getTime(),
                            currentEndMs - summary.totalFakeAddedMs
                        )
                    );
                    const rolledBackMonths = Math.max(
                        1,
                        getMonthsDiff(existingSub.startOn, rolledBackEndDate)
                    );

                    await tx.subscriptionUser.update({
                        where: { id: existingSub.id },
                        data: {
                            endOn: rolledBackEndDate,
                            month: rolledBackMonths,
                            isActive: rolledBackEndDate.getTime() > Date.now(),
                        },
                    });
                }

                const targetDraftPaymentIds = [payment.id, ...summary.fakePaymentIds];

                await tx.draftSubscriptionUser.deleteMany({
                    where: {
                        userId: payment.userId,
                        paymantId: { in: targetDraftPaymentIds },
                    },
                });

                let deletedFakePaymentsCount = 0;
                if (summary.fakePaymentIds.length > 0) {
                    const deletedResult = await tx.payment.deleteMany({
                        where: {
                            id: { in: summary.fakePaymentIds },
                        },
                    });
                    deletedFakePaymentsCount = deletedResult.count;
                }

                return {
                    message: "Correct payment approved and fake records cleaned via aggregation",
                    action: "approve",
                    payment: approvedPayment,
                    deletedFakePaymentsCount,
                };
            }

            const draftSub = await tx.draftSubscriptionUser.findFirst({
                where: {
                    paymantId: payment.id,
                    userId: payment.userId,
                },
                select: {
                    id: true,
                    startOn: true,
                    endOn: true,
                },
            });

            if (payment.isPayAutoAccepted && existingSub && draftSub) {
                const draftDurationMs = Math.max(
                    0,
                    new Date(draftSub.endOn).getTime() - new Date(draftSub.startOn).getTime()
                );

                const currentEndMs = new Date(existingSub.endOn).getTime();
                const rolledBackEndDate = new Date(
                    Math.max(
                        new Date(existingSub.startOn).getTime(),
                        currentEndMs - draftDurationMs
                    )
                );

                const isStillActive = rolledBackEndDate.getTime() > Date.now();
                const rolledBackMonths = getMonthsDiff(existingSub.startOn, rolledBackEndDate);

                await tx.subscriptionUser.update({
                    where: { id: existingSub.id },
                    data: {
                        endOn: rolledBackEndDate,
                        month: rolledBackMonths,
                        isActive: isStillActive,
                        status: 'paid'
                    },
                });
            }

            await tx.draftSubscriptionUser.deleteMany({
                where: {
                    paymantId: payment.id,
                    userId: payment.userId,
                },
            });

            await tx.payment.delete({
                where: { id: payment.id },
            });

            return {
                message: "Fake payment permanently deleted and subscription duration rolled back",
                action: "reject",
                deletedPaymentId: payment.id,
            };
        });

        return result;
    } catch (error) {
        throw catchError(error);
    }
};


const normalizeBooleanQuery = (query: QueryParams): QueryParams => {
    const normalized: QueryParams = { ...query };

    for (const key of BOOLEAN_FILTER_KEYS   ) {
        const val = normalized[key];
        if (typeof val === "string") {
            const lower = val.trim().toLowerCase();
            if (lower === "true") {
                normalized[key] = true;
            } else if (lower === "false") {
                normalized[key] = false;
            }
        }
    }

    return normalized;
};

type DateRangeQuery = {
    startDate?: string;
    endDate?: string;
};

const buildCreatedAtFilter = (startDate?: string, endDate?: string) => {
    const createdAt: { gte?: Date; lte?: Date } = {};

    if (startDate) {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) {
            // যদি শুধু YYYY-MM-DD আসে তবে দিনের শুরু থেকে ধরবে
            if (/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
                start.setUTCHours(0, 0, 0, 0);
            }
            createdAt.gte = start;
        }
    }

    if (endDate) {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
            // যদি শুধু YYYY-MM-DD আসে তবে দিনের শেষ মুহূর্ত পর্যন্ত ধরবে
            if (/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
                end.setUTCHours(23, 59, 59, 999);
            }
            createdAt.lte = end;
        }
    }

    return Object.keys(createdAt).length > 0 ? { createdAt } : {};
};

const findByAllPaymentIntoDb = async (query: QueryParams & DateRangeQuery) => {
    try {
        const { startDate, endDate, ...restQuery } = query;
        const sanitizedQuery = normalizeBooleanQuery(restQuery as QueryParams);

        const builtQuery = new QueryBuilder(sanitizedQuery)
            .search(PAYMENT_SEARCH_FIELDS)
            .filter([...PAYMENT_FILTER_FIELDS, ...BOOLEAN_FILTER_KEYS])
            .scope({ isDeleted: false })
            .build("createdAt", PAYMENT_SORT_FIELDS);

        const dateFilter = buildCreatedAtFilter(startDate, endDate);

        const whereCondition = {
            ...builtQuery.where,
            ...dateFilter,
        };

        const [data, total] = await Promise.all([
            prisma.payment.findMany({
                where: whereCondition,
                orderBy: builtQuery.orderBy,
                skip: builtQuery.skip,
                take: builtQuery.take,
                select: {
                    id: true,
                    amount: true,
                    paymentStatus: true,
                    paymentMethod: true,
                    user: {
                        select: {
                            name: true,
                            email: true,
                            city: true,
                            phone: true,
                        },
                    },
                    isPayAuthorized: true,
                    isPayAutoAccepted: true,
                    txId: true,
                    createdAt: true,
                },
            }),
            prisma.payment.count({
                where: whereCondition,
            }),
        ]);

        return {
            meta: meta(total, builtQuery),
            data,
        };
    } catch (error) {
        throw catchError(error);
    }
};




const PaymentServices = {
    paymentRecordedIntoDb,
    checkedServerIpAddress,
    getLatestPaymentStatusFromDb,
    verifySubscriptionPaymentIntoDb,
    reviewAutoPaymentByAdminIntoDb,
    findByAllPaymentIntoDb
};

export default PaymentServices;
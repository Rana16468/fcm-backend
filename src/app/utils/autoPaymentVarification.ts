import { PaymentStatus, SubscriptionStatus } from "@prisma/client";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { prisma } from "../../prisma";
import catchError from "../errors/catchError";

dayjs.extend(utc);

type RawDateValue = Date | { $date: string } | string | undefined;

const toUtcDate = (value: RawDateValue, fallback?: Date): Date => {
    if (!value) {
        return fallback ? dayjs.utc(fallback).toDate() : dayjs.utc().toDate();
    }
    if (typeof value === "object" && "$date" in value) {
        return dayjs.utc(value.$date).toDate();
    }
    return dayjs.utc(value).toDate();
};

const autoPaymentVarification = async () => {
    try {
        const aggregatedCandidates = (await prisma.payment.aggregateRaw({
            pipeline: [
                {
                    $match: {
                        paymentStatus: PaymentStatus.unpaid,
                        isPayAuthorized: false,
                        isPayAutoAccepted: false,
                        isDeleted: { $ne: true },
                    },
                },
                {
                    $lookup: {
                        from: "draf_subscription_users",
                        let: { paymentObjId: "$_id", userObjId: "$userId" },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $and: [
                                            { $eq: ["$paymantId", "$$paymentObjId"] },
                                            { $eq: ["$userId", "$$userObjId"] },
                                            { $ne: ["$isDeleted", true] },
                                        ],
                                    },
                                },
                            },
                            { $limit: 1 },
                        ],
                        as: "draft",
                    },
                },
                { $unwind: "$draft" },
                {
                    $lookup: {
                        from: "subscription_user",
                        let: { userObjId: "$userId" },
                        pipeline: [
                            {
                                $match: {
                                    $expr: { $eq: ["$userId", "$$userObjId"] },
                                },
                            },
                            { $sort: { createdAt: -1 } },
                            { $limit: 1 },
                        ],
                        as: "existingSub",
                    },
                },
                {
                    $addFields: {
                        prevSub: { $arrayElemAt: ["$existingSub", 0] },
                        draftDurationMs: {
                            $max: [
                                0,
                                { $subtract: ["$draft.endOn", "$draft.startOn"] },
                            ],
                        },
                    },
                },
                {
                    $addFields: {
                        hasActiveRemaining: {
                            $gt: [
                                {
                                    $ifNull: [
                                        "$prevSub.endOn",
                                        { $dateFromParts: { year: 1970, month: 1, day: 1 } },
                                    ],
                                },
                                "$$NOW",
                            ],
                        },
                    },
                },
                {
                    $addFields: {
                        // মেয়াদ বাকি থাকলে পুরাতন startOn অপরিবর্তিত; এক্সপায়ার হলে নতুন শুরু ($$NOW)
                        finalStartOn: {
                            $cond: {
                                if: "$hasActiveRemaining",
                                then: "$prevSub.startOn",
                                else: "$$NOW",
                            },
                        },
                        // মেয়াদ বাকি থাকলে prevSub.endOn এর সাথে নতুন সময় যোগ; এক্সপায়ার হলে $$NOW এর সাথে নতুন সময় যোগ
                        finalEndOn: {
                            $cond: {
                                if: "$hasActiveRemaining",
                                then: {
                                    $dateAdd: {
                                        startDate: "$prevSub.endOn",
                                        unit: "millisecond",
                                        amount: "$draftDurationMs",
                                    },
                                },
                                else: {
                                    $dateAdd: {
                                        startDate: "$$NOW",
                                        unit: "millisecond",
                                        amount: "$draftDurationMs",
                                    },
                                },
                            },
                        },
                    },
                },
                {
                    $addFields: {
                        month: {
                            $max: [
                                1,
                                {
                                    $dateDiff: {
                                        startDate: "$finalStartOn",
                                        endDate: "$finalEndOn",
                                        unit: "month",
                                    },
                                },
                            ],
                        },
                    },
                },
                {
                    $project: {
                        _id: 1,
                        userId: 1,
                        amount: 1,
                        month: 1,
                        draftId: "$draft._id",
                        prevSubId: "$prevSub._id",
                        finalStartOn: 1,
                        finalEndOn: 1,
                    },
                },
            ],
        })) as unknown as Array<{
            _id: { $oid: string };
            userId: { $oid: string };
            amount: number;
            month: number;
            draftId: { $oid: string };
            prevSubId?: { $oid: string };
            finalStartOn: RawDateValue;
            finalEndOn: RawDateValue;
        }>;

        if (!Array.isArray(aggregatedCandidates) || aggregatedCandidates.length === 0) {
            return {
                message: "No pending payments found for auto verification",
                processedCount: 0,
            };
        }

        const targetItem = aggregatedCandidates[0];
        const paymentId = targetItem._id.$oid;
        const targetUserId = targetItem.userId.$oid;
        const startOn = toUtcDate(targetItem.finalStartOn);
        const endOn = toUtcDate(targetItem.finalEndOn);

        const txResult = await prisma.$transaction(async (tx) => {
            const updatedPayment = await tx.payment.update({
                where: { id: paymentId },
                data: {
                    isPayAutoAccepted: true,
                    isPayAuthorized: false,
                    paymentStatus: PaymentStatus.paid,
                },
                select: {
                    id: true,
                    userId: true,
                    amount: true,
                    paymentStatus: true,
                    isPayAutoAccepted: true,
                },
            });

            const subscriptionData = {
                amount: targetItem.amount,
                month: Number(targetItem.month) || 1,
                isActive: true,
                status: SubscriptionStatus.paid,
                startOn,
                endOn,
                isDeleted: false,
            };

            const subscriptionUser = targetItem.prevSubId
                ? await tx.subscriptionUser.update({
                      where: { id: targetItem.prevSubId.$oid },
                      data: subscriptionData,
                  })
                : await tx.subscriptionUser.create({
                      data: {
                          userId: targetUserId,
                          ...subscriptionData,
                      },
                  });

            return {
                payment: updatedPayment,
                subscriptionUser,
            };
        });

        return {
            message: "Auto payment verification completed via aggregation pipeline + dayjs",
            data: txResult,
        };
    } catch (error) {
        throw catchError(error);
    }
};

export default autoPaymentVarification;
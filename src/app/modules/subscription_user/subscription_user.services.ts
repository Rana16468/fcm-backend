import { SubscriptionStatus, SubscriptionUser } from "@prisma/client";
import catchError from "../../errors/catchError";
import AppError from "../../errors/AppError";
import httpStatus from 'http-status'
import calculateSubscriptionPeriod from "../../utils/calculateSubscriptionPeriod";
import prisma from "../../shared/prisma";
type TAddSubscriptionPayload = Partial<SubscriptionUser> & { userId: string };

const addedSubscriptionUserIntoDb = async (payload: TAddSubscriptionPayload) => {
    try {
        const { userId } = payload ?? {};
        if (!userId) throw new AppError(httpStatus.BAD_REQUEST, "userId is required");

        const month = Math.max(1, Number(payload.month) || 1);
        const amount = Number(payload.amount) || 0;
        const status =
            payload.status ?? (amount > 0 ? SubscriptionStatus.paid : SubscriptionStatus.free);
        const isActive = payload.isActive ?? true;

        const startOn = payload.startOn ? new Date(payload.startOn) : new Date();
        const endOn = payload.endOn
            ? new Date(payload.endOn)
            : calculateSubscriptionPeriod(month, startOn).endOn;

        const data = { amount, month, isActive, status, startOn, endOn, isDeleted: false };

        return await prisma.$transaction(async (tx) => {

            
            const existing = await tx.subscriptionUser.findFirst({
                where: { userId, isDeleted: false },
                orderBy: { createdAt: "desc" },
                select: { id: true },
            });

            return existing
                ? await tx.subscriptionUser.update({ where: { id: existing.id }, data })
                : await tx.subscriptionUser.create({ data: { userId, ...data } });
        });
    } catch (error) {
        throw catchError(error);
    }
};

const mySubscriptionStatusIntoDb = async (userId: string) => {
    try {
        const now = new Date();

        const sub = await prisma.subscriptionUser.findFirst({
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

        const isActiveSub = Boolean(sub);
        // console.log("--------------checked----------------------------")
        // console.log({
        //     hasSubscription: isActiveSub,
        //     plan: sub?.status ?? null,
        //     startOn: sub?.startOn ?? null,
        //     endOn: sub?.endOn ?? null,
        // })

        return {
            hasSubscription: isActiveSub,
            plan: sub?.status ?? null, // "free" | "paid" | null
            startOn: sub?.startOn ?? null,
            endOn: sub?.endOn ?? null,
        };
    } catch (error) {
        throw catchError(error);
    }
};

const SubscriptionUserServices = {
    addedSubscriptionUserIntoDb,
    mySubscriptionStatusIntoDb,

};

export default SubscriptionUserServices
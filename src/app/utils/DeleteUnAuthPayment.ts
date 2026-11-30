import { PaymentStatus } from "@prisma/client";
import { prisma } from "../../prisma";

const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

const DeleteUnAuthPayment = async () => {
    try {
        const cutoff = new Date(Date.now() - FIFTEEN_DAYS_MS);

        const [deletedPayments, deletedDrafts] = await prisma.$transaction([
            prisma.payment.deleteMany({
                where: {
                    paymentStatus: PaymentStatus.unpaid,
                    draftSubscriptionUser: {
                        is: {
                            isDeleted: false,
                            createdAt: { lt: cutoff },
                        },
                    },
                },
            }),
            prisma.draftSubscriptionUser.deleteMany({
                where: {
                    isDeleted: false,
                    createdAt: { lt: cutoff },
                },
            }),
        ]);

        return {
            deletedDraftsCount: deletedDrafts.count,
            deletedPaymentsCount: deletedPayments.count,
        };
    } catch {
        return {
            deletedDraftsCount: 0,
            deletedPaymentsCount: 0,
        };
    }
};

export default DeleteUnAuthPayment;
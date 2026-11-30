import { SPaymentMethod, SubscriptionStatus } from '@prisma/client';
import { z } from 'zod'
const createPaymentSchema = z.object({
    body: z.object({

        amount: z
            .number({ error: "Amount must be a number" })
            .nonnegative("Amount cannot be negative")
            .default(0),
        month: z
            .number({ error: "Month must be a number" })
            .int("Month must be an integer")
            .min(1, "Minimum subscription period is 1 month")
            .default(1),

        status: z.enum(SubscriptionStatus).default("paid"),

        startOn: z.coerce.date({ error: "startOn is required" }),
        endOn: z.coerce.date({ error: "endOn is required" }),
        txId: z.string({ error: "txId is required" }),
        paymentMethod: z.enum(SPaymentMethod)

    })
});

const ReviewAutoPaymentSchema = z.object({
    body: z.object({
        paymentId: z.string({ error: "paymentId is required" }),
        action: z.enum(["reject", "approve"])
    })

})

const PaymentValidation = {
    createPaymentSchema,
    ReviewAutoPaymentSchema
};

export default PaymentValidation
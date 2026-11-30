import { SubscriptionStatus } from "@prisma/client";
import { z } from "zod";




const createSubscriptionUserSchema = z.object({
    body: z.object({
        userId: z.string({ error: "user id is required" }),

        amount: z
            .number({ error: "Amount must be a number" })
            .nonnegative("Amount cannot be negative")
            .default(0),
        month: z
            .number({ error: "Month must be a number" })
            .int("Month must be an integer")
            .min(1, "Minimum subscription period is 1 month")
            .default(1),
        isActive: z.boolean().default(true).optional(),
        status: z.enum(SubscriptionStatus).default("free"),

        startOn: z.coerce.date().optional(),
        endOn: z.coerce.date().optional(),
    })

});


const updateSubscriptionUserSchema = z.object({

    body: z.object({
            userId: z.string({ error: "user id is required" }),

            amount: z.number().nonnegative("Amount cannot be negative").optional(),
            month: z
                .number()
                .int("Month must be an integer")
                .min(1, "Minimum subscription period is 1 month")
                .optional(),
            isActive: z.boolean().optional(),
            status: z.enum(SubscriptionStatus).default("free"),
            startOn: z.coerce.date().optional(),
            endOn: z.coerce.date().optional(),
            isDeleted: z.boolean().optional(),
        })

});


const SubscriptionUserValidation = {
    createSubscriptionUserSchema,
    updateSubscriptionUserSchema

};

export default SubscriptionUserValidation


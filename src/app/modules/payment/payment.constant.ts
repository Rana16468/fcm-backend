export type AdminReviewAction = "approve" | "reject";

export type FakeRollbackSummary = {
    totalFakeAddedMs: number;
    fakePaymentIds: string[];
};

export const BOOLEAN_FILTER_KEYS = ["isPayAuthorized", "isPayAutoAccepted"] as const;

export const PAYMENT_SEARCH_FIELDS = [
    "user.name",
    "user.email",
    "user.city",
    "user.phone",
];

export const PAYMENT_FILTER_FIELDS = [
    "paymentStatus",
    "paymentMethod",
    "txId",
];

export const PAYMENT_SORT_FIELDS = [
    "createdAt",
    "updatedAt",
    "amount",
    "paymentStatus",
    "paymentMethod",
] as const;

export type AdminReviewAction = "approve" | "reject";

export type FakeRollbackSummary = {
    totalFakeAddedMs: number;
    fakePaymentIds: string[];
};
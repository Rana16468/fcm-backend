export interface IAdminPaymentEmailData {
    userId: string;
    userName: string;
    userEmail?: string | null;
    userPhone?: string | null;
    businessName: string;
    amount?: number | string;
    txId: string;
    paymentMethod: string;
    verifyUrl: string;
}

const adminPaymentVerifyTemplate = ({
    userId,
    userName,
    userEmail,
    userPhone,
    businessName,
    amount,
    txId,
    paymentMethod,
    verifyUrl,
}: IAdminPaymentEmailData): { subject: string; htmlContent: string; textContent: string } => {
    const safeName = userName || "Unknown User";
    const safeBusiness = businessName || "N/A";
    const amountRow =
        amount !== undefined && amount !== null
            ? `<p style="margin: 4px 0;"><strong>Amount:</strong> ${amount} BDT</p>`
            : "";

    const subject = `Action Required: Verify Payment ${txId} (${safeBusiness})`;

    const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #111827; margin-top: 0;">New Payment Verification Request</h2>
      <p>A user has submitted a payment and is waiting for verification.</p>
      <div style="background: #f9fafb; padding: 14px; border-radius: 6px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>User Name:</strong> ${safeName}</p>
        <p style="margin: 4px 0;"><strong>User ID:</strong> ${userId}</p>
        <p style="margin: 4px 0;"><strong>Email:</strong> ${userEmail || "N/A"}</p>
        <p style="margin: 4px 0;"><strong>Phone:</strong> ${userPhone || "N/A"}</p>
        <p style="margin: 4px 0;"><strong>Business Name:</strong> ${safeBusiness}</p>
        <p style="margin: 4px 0;"><strong>Payment Method:</strong> ${paymentMethod}</p>
        <p style="margin: 4px 0;"><strong>Transaction ID (txId):</strong> ${txId}</p>
        ${amountRow}
      </div>
      <p>Click the button below to open the admin payment dashboard filtered by <strong>txId</strong> and <strong>userId</strong>, match your SMS, and approve:</p>
      <div style="margin: 20px 0;">
        <a href="${verifyUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: bold;">
          Verify & Approve Payment
        </a>
      </div>
      <p style="color: #6b7280; font-size: 12px; word-break: break-all;">
        Direct URL: ${verifyUrl}
      </p>
    </div>
  `;

    const textContent = `New payment submitted. User: ${safeName} (${userId}), Business: ${safeBusiness}, Method: ${paymentMethod}, txId: ${txId}. Verify here: ${verifyUrl}`;

    return { subject, htmlContent, textContent };
};

export default adminPaymentVerifyTemplate;


export interface IUserPaymentEmailData {
    userName: string;
    businessName: string;
    amount?: number | string;
    txId: string;
    paymentMethod: string;
}

const userPaymentReceivedTemplate = ({
    userName,
    businessName,
    amount,
    txId,
    paymentMethod,
}: IUserPaymentEmailData): { subject: string; htmlContent: string; textContent: string } => {
    const safeName = userName || "Customer";
    const safeBusiness = businessName || "N/A";
    const amountRow =
        amount !== undefined && amount !== null
            ? `<p><strong>Amount:</strong> ${amount} BDT</p>`
            : "";

    const subject = `Payment Received (${txId}) - Verification in Progress`;

    const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #111827; margin-top: 0;">We Have Received Your Payment</h2>
      <p>Hello <strong>${safeName}</strong>,</p>
      <p>
        We have received your payment submission. Please wait up to <strong>15 minutes</strong>—our system/admin team is verifying your transaction and will activate your subscription shortly.
      </p>
      <div style="background: #f9fafb; padding: 14px; border-radius: 6px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Business Name:</strong> ${safeBusiness}</p>
        <p style="margin: 4px 0;"><strong>Transaction ID (txId):</strong> ${txId}</p>
        <p style="margin: 4px 0;"><strong>Payment Method:</strong> ${paymentMethod}</p>
        ${amountRow ? `<div style="margin: 4px 0;">${amountRow}</div>` : ""}
      </div>
      <p style="color: #6b7280; font-size: 13px;">
        If you have any questions, please reply to this email with your Transaction ID.
      </p>
    </div>
  `;

    const textContent = `Hello ${safeName}, we have received your payment (txId: ${txId}, method: ${paymentMethod}) for ${safeBusiness}. Please wait up to 15 minutes while we verify and activate your subscription.`;

    return { subject, htmlContent, textContent };
};
export default userPaymentReceivedTemplate;

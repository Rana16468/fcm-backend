import status from "http-status";
import config from "../../config";
import AppError from "../../errors/AppError";

export interface SendBrevoEmailParams {
    toEmail: string;
    toName?: string;
    subject: string;
    htmlContent?: string;
    textContent?: string;
    replyToEmail?: string;
    replyToName?: string;
}

export interface SendBrevoEmailResponse {
    success: boolean;
    messageId: string | null;
    raw: Record<string, unknown>;
}

interface BrevoEmailPayload {
    sender: {
        name: string;
        email: string;
    };
    to: Array<{
        email: string;
        name: string;
    }>;
    subject: string;
    htmlContent?: string;
    textContent?: string;
    replyTo?: {
        email: string;
        name: string;
    };
}

const sendBrevoEmail = async ({
    toEmail,
    toName,
    subject,
    htmlContent,
    textContent,
    replyToEmail,
    replyToName,
}: SendBrevoEmailParams): Promise<SendBrevoEmailResponse> => {
    const apiKey = config.brevo_email.brevo_api_key;
    const senderEmail = config.brevo_email.brevo_sender_email;
    const senderName = config.brevo_email.brevo_sender_name as string;

    if (!apiKey) {
        throw new AppError(status.NOT_EXTENDED, 'BREVO_API_KEY is missing in environment variables.');
    }
    if (!senderEmail) {
        throw new AppError(status.NOT_EXTENDED, 'BREVO_SENDER_EMAIL is missing in environment variables.');
    }
    if (!toEmail || typeof toEmail !== 'string') {
        throw new AppError(status.NOT_EXTENDED, 'Valid recipient toEmail is required.');
    }
    if (!subject || (!htmlContent && !textContent)) {
        throw new AppError(status.NOT_EXTENDED, 'Email subject and at least htmlContent or textContent are required.');
    }

    const payload: BrevoEmailPayload = {
        sender: {
            name: senderName,
            email: senderEmail,
        },
        to: [
            {
                email: toEmail.trim(),
                name: (toName || toEmail).trim(),
            },
        ],
        subject,
    };

    if (htmlContent) payload.htmlContent = htmlContent;
    if (textContent) payload.textContent = textContent;
    if (replyToEmail) {
        payload.replyTo = {
            email: replyToEmail,
            name: replyToName || replyToEmail,
        };
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': apiKey,
            'content-type': 'application/json',
            accept: 'application/json',
        },
        body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as {
        messageId?: string;
        [key: string]: unknown;
    };

    if (!response.ok) {
        throw new Error(`Brevo API failed (${response.status}): ${JSON.stringify(data)}`);
    }

    return {
        success: true,
        messageId: data.messageId || null,
        raw: data,
    };
};

export default sendBrevoEmail;
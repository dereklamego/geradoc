import { env } from '../../config/env.ts';

export interface EmailMessage {
    to: string;
    subject: string;
    html: string;
    text: string;
    // Resend sends a message once per key within 24 h: a retried webhook that
    // already sent this e-mail gets the first response back instead of a copy.
    idempotencyKey?: string;
}

// Sends a transactional e-mail through Resend's HTTP API (no SDK needed).
// Returns false — without throwing — when e-mail isn't configured or the
// provider rejects the message: callers (e.g. the Stripe webhook) must never
// fail because a notification couldn't be delivered.
// Non-production stages tag the subject so test e-mails are easy to tell apart.
const subjectPrefix = env.APP_STAGE && env.APP_STAGE !== 'prod' ? `[${env.APP_STAGE.toUpperCase()}] ` : '';

export async function sendEmail(message: EmailMessage): Promise<boolean> {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
        console.warn(`[email] RESEND_API_KEY/EMAIL_FROM não configurados — e-mail "${message.subject}" não enviado.`);
        return false;
    }

    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${env.RESEND_API_KEY}`,
                'Content-Type': 'application/json',
                ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
            },
            body: JSON.stringify({
                from: env.EMAIL_FROM,
                to: [message.to],
                subject: subjectPrefix + message.subject,
                html: message.html,
                text: message.text,
            }),
            signal: AbortSignal.timeout(8000),
        });

        if (!res.ok) {
            console.error(`[email] Resend respondeu ${res.status}: ${await res.text().catch(() => '')}`);
            return false;
        }
        return true;
    } catch (err) {
        console.error('[email] Falha ao enviar e-mail:', err);
        return false;
    }
}

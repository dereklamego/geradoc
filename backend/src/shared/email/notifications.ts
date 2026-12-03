import { env } from '../../config/env.ts';
import { sendEmail } from './email.service.ts';
import {
    EmailContent,
    welcomeEmail,
    purchaseConfirmedEmail,
    paymentReceivedEmail,
    paymentFailedEmail,
    planChangedEmail,
} from './email.templates.ts';

// One function per account event. All of them are safe to `await` from request
// handlers and webhooks: they never throw, and report (true/false) whether the
// message was handed to the provider.

interface Recipient {
    id: string;
    name: string;
    email: string;
}

// idempotencyKey: one per real-world occurrence (a checkout, an invoice, a
// webhook event), so a webhook retried after the e-mail went out doesn't send
// it twice. Keys are prefixed with the e-mail type.
export interface DeliveryOptions {
    idempotencyKey?: string;
}

async function deliver(
    event: string,
    user: Recipient,
    build: () => EmailContent,
    options: DeliveryOptions = {},
): Promise<boolean> {
    try {
        const idempotencyKey = options.idempotencyKey ? `${event}:${options.idempotencyKey}` : undefined;
        const sent = await sendEmail({ to: user.email, ...build(), idempotencyKey });
        console.log(`[email:${event}] ${sent ? 'enviado' : 'NÃO enviado'} (user ${user.id})`);
        return sent;
    } catch (err) {
        console.error(`[email:${event}] erro (user ${user.id}):`, err);
        return false;
    }
}

const appUrl = () => env.FRONTEND_URL;

export function notifyWelcome(user: Recipient) {
    return deliver('welcome', user, () => welcomeEmail({ name: user.name, appUrl: appUrl() }));
}

export function notifyPurchaseConfirmed(user: Recipient, a: {
    plan: string;
    billingCycle: string | null;
    amount: string | null;
    nextRenewal: Date | null;
}, options?: DeliveryOptions) {
    return deliver('purchase', user, () => purchaseConfirmedEmail({ name: user.name, appUrl: appUrl(), ...a }), options);
}

export function notifyPaymentReceived(user: Recipient, a: {
    plan: string;
    amount: string;
    paidAt: Date;
    nextRenewal: Date | null;
    invoiceUrl: string | null;
}, options?: DeliveryOptions) {
    return deliver('payment_received', user, () => paymentReceivedEmail({ name: user.name, appUrl: appUrl(), ...a }), options);
}

export function notifyPaymentFailed(
    user: Recipient,
    a: { amount: string | null; nextAttempt: Date | null },
    options?: DeliveryOptions,
) {
    return deliver('payment_failed', user, () => paymentFailedEmail({ name: user.name, appUrl: appUrl(), ...a }), options);
}

export function notifyPlanChanged(user: Recipient, a: {
    fromPlan: string;
    toPlan: string;
    kind: 'changed' | 'scheduled';
    effectiveAt: Date | null;
}, options?: DeliveryOptions) {
    if (a.fromPlan === a.toPlan) return Promise.resolve(false);
    return deliver('plan_changed', user, () => planChangedEmail({ name: user.name, appUrl: appUrl(), ...a }), options);
}

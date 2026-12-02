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

async function deliver(event: string, user: Recipient, build: () => EmailContent): Promise<boolean> {
    try {
        const sent = await sendEmail({ to: user.email, ...build() });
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
}) {
    return deliver('purchase', user, () => purchaseConfirmedEmail({ name: user.name, appUrl: appUrl(), ...a }));
}

export function notifyPaymentReceived(user: Recipient, a: {
    plan: string;
    amount: string;
    paidAt: Date;
    nextRenewal: Date | null;
    invoiceUrl: string | null;
}) {
    return deliver('payment_received', user, () => paymentReceivedEmail({ name: user.name, appUrl: appUrl(), ...a }));
}

export function notifyPaymentFailed(user: Recipient, a: { amount: string | null; nextAttempt: Date | null }) {
    return deliver('payment_failed', user, () => paymentFailedEmail({ name: user.name, appUrl: appUrl(), ...a }));
}

export function notifyPlanChanged(user: Recipient, a: {
    fromPlan: string;
    toPlan: string;
    kind: 'changed' | 'scheduled';
    effectiveAt: Date | null;
}) {
    if (a.fromPlan === a.toPlan) return Promise.resolve(false);
    return deliver('plan_changed', user, () => planChangedEmail({ name: user.name, appUrl: appUrl(), ...a }));
}

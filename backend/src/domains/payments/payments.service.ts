import Stripe from 'stripe';
import { StripeProvider } from './providers/stripe.provider.ts';
import { prisma } from '../../shared/db/prisma.ts';
import { env } from '../../config/env.ts';
import {
    notifyPurchaseConfirmed,
    notifyPaymentReceived,
    notifyPaymentFailed,
    notifyPlanChanged,
} from '../../shared/email/notifications.ts';
import { formatMoney } from '../../shared/email/email.templates.ts';

// Stripe price IDs come from the environment (live IDs in production).
// The fallbacks are the test-mode prices, used in local development only:
// env.ts refuses to boot with a live secret key and any of these unset.
const priceMap: Record<string, Record<string, string>> = {
    PROFISSIONAL: {
        monthly: env.STRIPE_PRICE_PRO_MONTHLY || 'price_1TLwd6A0OtV1xbr3fPfck816',
        quarterly: env.STRIPE_PRICE_PRO_QUARTERLY || 'price_1TLwhfA0OtV1xbr3Wdva7qR0',
        yearly: env.STRIPE_PRICE_PRO_YEARLY || 'price_1TLwpUA0OtV1xbr3t4vyqNFS',
    },
    EMPRESARIAL: {
        monthly: env.STRIPE_PRICE_BUSINESS_MONTHLY || 'price_1TLwfIA0OtV1xbr3sCGL32aT',
        quarterly: env.STRIPE_PRICE_BUSINESS_QUARTERLY || 'price_1TLwjvA0OtV1xbr31kanzs0l',
        yearly: env.STRIPE_PRICE_BUSINESS_YEARLY || 'price_1TLwqjA0OtV1xbr31QwZ2vMr',
    }
};

function getPlanInfoByPriceId(priceId: string) {
    for (const [plan, cycles] of Object.entries(priceMap)) {
        for (const [cycle, id] of Object.entries(cycles)) {
            if (id === priceId) return { plan, billingCycle: cycle };
        }
    }
    return { plan: 'FREE', billingCycle: null };
}

// Stripe SDK v22 moved a few fields off the top-level objects in its types,
// even though the API still returns them. These helpers read the canonical
// location with a fallback so the code is robust across API versions.

// Subscription id referenced by an invoice (top-level → parent details).
function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
    const inv = invoice as any;
    const sub = inv.subscription ?? inv.parent?.subscription_details?.subscription ?? null;
    return typeof sub === 'string' ? sub : sub?.id ?? null;
}

// Current period bounds of a subscription (top-level → first item).
function getSubscriptionPeriod(subscription: Stripe.Subscription): { start: number; end: number } {
    const sub = subscription as any;
    const item = sub.items?.data?.[0];
    return {
        start: sub.current_period_start ?? item?.current_period_start,
        end: sub.current_period_end ?? item?.current_period_end,
    };
}

export class PaymentService {
    constructor(private stripeProvider: StripeProvider) { }

    async createCheckoutSession(userId: string, plan: string, billingCycle: string) {
        if (plan === 'FREE') {
            throw new Error('O plano FREE não requer cobrança no Stripe.');
        }

        const planConfig = priceMap[plan.toUpperCase()];
        if (!planConfig) throw new Error('Plano inválido.');

        const priceId = planConfig[billingCycle.toLowerCase()];
        if (!priceId) throw new Error('Ciclo de cobrança inválido.');

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new Error('Usuário não encontrado.');

        const successUrl = `${env.FRONTEND_URL}/app/assinatura?success=true&session_id={CHECKOUT_SESSION_ID}`;
        const cancelUrl = `${env.FRONTEND_URL}/app/assinatura?canceled=true`;

        const session = await this.stripeProvider.createCheckoutSession({
            userId,
            priceId,
            successUrl,
            cancelUrl,
            customerId: user.stripeCustomerId,
            customerEmail: user.email,
        });
        return { url: session.url };
    }

    async createPortalSession(userId: string) {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new Error('Usuário não encontrado.');

        const customerId = await this.stripeProvider.ensureCustomer({
            customerId: user.stripeCustomerId,
            email: user.email,
            name: user.name,
            userId: user.id,
        });

        if (customerId !== user.stripeCustomerId) {
            await prisma.user.update({
                where: { id: userId },
                data: { stripeCustomerId: customerId },
            });
        }

        const returnUrl = `${env.FRONTEND_URL}/app/perfil`;
        const session = await this.stripeProvider.createPortalSession(customerId, returnUrl);
        return { url: session.url };
    }

    async getPaymentMethod(userId: string) {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.stripeCustomerId) return { paymentMethod: null };

        const pm = await this.stripeProvider.getDefaultPaymentMethod(user.stripeCustomerId);
        if (!pm || !pm.card) return { paymentMethod: null };

        return {
            paymentMethod: {
                brand: pm.card.brand,
                last4: pm.card.last4,
                expMonth: pm.card.exp_month,
                expYear: pm.card.exp_year,
            },
        };
    }

    async cancelSubscription(userId: string) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { subscription: true }
        });

        if (!user || !user.stripeSubscriptionId) {
            throw new Error('Usuário não possui assinatura ativa no Stripe.');
        }

        const subscription = await this.stripeProvider.cancelSubscription(user.stripeSubscriptionId);

        const sub = await prisma.subscription.update({
            where: { userId },
            data: { cancelAtPeriodEnd: true },
        });

        const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
        await prisma.planEvent.create({
            data: {
                userId,
                fromPlan: dbUser?.plan ?? 'UNKNOWN',
                toPlan: 'FREE',
                eventType: 'cancel',
                actorId: userId,
                metadata: { cancelAt: sub.currentPeriodEnd.toISOString() },
            },
        });

        // "Cancelamento agendado": the plan only drops to FREE at period end.
        await notifyPlanChanged(user, {
            fromPlan: dbUser?.plan ?? user.plan,
            toPlan: 'FREE',
            kind: 'scheduled',
            effectiveAt: sub.currentPeriodEnd,
        });

        return { message: 'Assinatura cancelada com sucesso. Você ainda tem acesso até o fim do período atual.' };
    }

    async handleWebhook(rawBody: string | Buffer, signature: string) {
        if (!env.STRIPE_WEBHOOK_SECRET) {
            throw new Error('Missing Stripe Webhook Secret');
        }

        const stripe = this.stripeProvider.getClient();
        let event: Stripe.Event;

        try {
            event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
        } catch (err: any) {
            console.error('Webhook signature verification failed:', err.message);
            throw new Error(`Webhook Error: ${err.message}`);
        }

        // Idempotency Check
        const existingEvent = await prisma.stripeEvent.findUnique({ where: { id: event.id } });
        if (existingEvent) {
            console.log(`Evento ${event.id} já foi processado. Ignorando.`);
            return { received: true };
        }

        console.log(`Processando Webhook: ${event.type}`);

        // The event is only recorded as processed AFTER the switch below
        // succeeds. If it throws, we re-throw without recording it, so
        // Stripe's retry can attempt processing again instead of the event
        // being silently skipped by the idempotency check above.
        try {
            switch (event.type) {
                case 'checkout.session.completed': {
                    const session = event.data.object as Stripe.Checkout.Session;
                    const userId = session.client_reference_id;
                    if (userId && session.subscription) {
                        await prisma.user.update({
                            where: { id: userId },
                            data: {
                                stripeCustomerId: session.customer as string,
                                stripeSubscriptionId: session.subscription as string,
                            }
                        });
                        // The purchase e-mail below already tells the user about
                        // the new plan, so the generic "plan changed" one is skipped.
                        const synced = await this.syncSubscription(session.subscription as string, userId, { notifyPlanChange: false });
                        if (synced) {
                            await notifyPurchaseConfirmed(synced.user, {
                                plan: synced.plan,
                                billingCycle: synced.billingCycle,
                                amount: typeof session.amount_total === 'number'
                                    ? formatMoney(session.amount_total, session.currency ?? 'brl')
                                    : null,
                                nextRenewal: synced.periodEnd,
                            });
                        }
                    }
                    break;
                }
                case 'customer.subscription.created':
                case 'customer.subscription.updated':
                case 'customer.subscription.deleted': {
                    const subscription = event.data.object as Stripe.Subscription;
                    await this.syncSubscription(subscription.id);
                    break;
                }
                case 'invoice.payment_succeeded':
                case 'invoice.payment_failed': {
                    const invoice = event.data.object as Stripe.Invoice;
                    const subId = getInvoiceSubscriptionId(invoice);
                    const synced = subId ? await this.syncSubscription(subId) : null;
                    await this.notifyInvoice(event.type, invoice, synced);
                    break;
                }
            }
        } catch (err: any) {
            console.error(`Erro ao processar evento ${event.type}:`, err);
            throw err;
        }

        // upsert (not create): if Stripe delivered the same event twice at the
        // same time, the second writer must not fail on the primary key.
        await prisma.stripeEvent.upsert({
            where: { id: event.id },
            create: { id: event.id, type: event.type },
            update: {},
        });

        return { received: true };
    }

    // E-mails for invoice events. Never throws (see notifications.ts).
    private async notifyInvoice(
        eventType: 'invoice.payment_succeeded' | 'invoice.payment_failed',
        invoice: Stripe.Invoice,
        synced: Awaited<ReturnType<PaymentService['syncSubscription']>> | null,
    ) {
        // Prefer the user resolved while syncing; fall back to the customer id.
        let user = synced?.user ?? null;
        if (!user) {
            const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
            if (customerId) user = await prisma.user.findFirst({ where: { stripeCustomerId: customerId } });
        }
        if (!user) {
            console.log(`[${eventType}] Usuário não encontrado para a fatura ${invoice.id}`);
            return;
        }

        const currency = invoice.currency || 'brl';

        if (eventType === 'invoice.payment_failed') {
            await notifyPaymentFailed(user, {
                amount: typeof invoice.amount_due === 'number' ? formatMoney(invoice.amount_due, currency) : null,
                nextAttempt: invoice.next_payment_attempt ? new Date(invoice.next_payment_attempt * 1000) : null,
            });
            return;
        }

        // payment_succeeded. The first invoice of a subscription is covered by
        // the "assinatura confirmada" e-mail (checkout.session.completed), and
        // R$ 0,00 invoices (e.g. 100% coupon, proration credit) aren't a payment.
        if ((invoice as any).billing_reason === 'subscription_create') return;
        if (!invoice.amount_paid) return;

        const paidAtSeconds = invoice.status_transitions?.paid_at ?? invoice.created;
        await notifyPaymentReceived(user, {
            plan: synced?.plan ?? user.plan,
            amount: formatMoney(invoice.amount_paid, currency),
            paidAt: new Date(paidAtSeconds * 1000),
            nextRenewal: synced?.periodEnd ?? null,
            invoiceUrl: invoice.hosted_invoice_url ?? null,
        });
    }

    // Mirrors the Stripe subscription into our DB. Returns the affected user
    // and resulting plan (or undefined when no user owns this subscription).
    private async syncSubscription(
        subscriptionId: string,
        providedUserId?: string,
        options: { notifyPlanChange: boolean } = { notifyPlanChange: true },
    ) {
        const stripeSubscription = await this.stripeProvider.retrieveSubscription(subscriptionId);
        
        let userId = providedUserId;
        if (!userId) {
            const user = await prisma.user.findFirst({
                where: { stripeSubscriptionId: subscriptionId }
            });
            if (!user) {
                console.log(`Usuário não encontrado para subscription ${subscriptionId}`);
                return;
            }
            userId = user.id;
        }

        const priceId = stripeSubscription.items.data[0]?.price.id;
        const { plan, billingCycle } = getPlanInfoByPriceId(priceId);

        let activePlan = plan;
        if (stripeSubscription.status === 'canceled' || stripeSubscription.status === 'unpaid') {
            activePlan = 'FREE';
        }

        const { start, end } = getSubscriptionPeriod(stripeSubscription);
        const newPeriodStart = new Date(start * 1000);
        const newPeriodEnd = new Date(end * 1000);

        // Read current cycle to detect renewal (reset usage when period rolls)
        const dbUser = await prisma.user.findUnique({ where: { id: userId } });
        const cycleRolled = !dbUser
            || !dbUser.currentPeriodStart
            || newPeriodStart.getTime() > dbUser.currentPeriodStart.getTime();

        // Order: cycle → usage reset → plan/status
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                currentPeriodStart: newPeriodStart,
                currentPeriodEnd: newPeriodEnd,
                ...(cycleRolled ? { monthlyUsage: 0 } : {}),
                plan: activePlan as any,
                stripeCustomerId: stripeSubscription.customer as string,
                stripeSubscriptionId: subscriptionId,
            }
        });

        await prisma.subscription.upsert({
            where: { userId },
            create: {
                userId,
                status: stripeSubscription.status,
                priceId: priceId,
                billingCycle: billingCycle,
                currentPeriodEnd: newPeriodEnd,
                cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
            },
            update: {
                status: stripeSubscription.status,
                priceId: priceId,
                billingCycle: billingCycle,
                currentPeriodEnd: newPeriodEnd,
                cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
            }
        });

        // Plan actually changed (upgrade/downgrade in the portal, or the
        // subscription ended and the account fell back to FREE).
        if (options.notifyPlanChange && dbUser && dbUser.plan !== activePlan) {
            await notifyPlanChanged(updatedUser, {
                fromPlan: dbUser.plan,
                toPlan: activePlan,
                kind: 'changed',
                effectiveAt: null,
            });
        }

        return { user: updatedUser, plan: activePlan, billingCycle, periodEnd: newPeriodEnd };
    }
}

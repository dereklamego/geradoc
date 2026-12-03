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
import { AppError } from '../../shared/http/errors.ts';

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

// Subscription statuses that keep the paid plan. past_due stays paid while
// Stripe retries the charge; it ends as canceled or unpaid if every retry fails.
const PAID_STATUSES = new Set(['active', 'trialing', 'past_due']);

const PLAN_RANK: Record<string, number> = { FREE: 0, PROFISSIONAL: 1, EMPRESARIAL: 2 };
const CYCLE_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export type PlanChangeResult =
    | { kind: 'noop' }
    | { kind: 'upgraded'; plan: string }
    | { kind: 'scheduled'; plan: string; effectiveAt: Date }
    | { kind: 'cancel-scheduled'; effectiveAt: Date };

// A delivery that claimed an event and never finished (the Lambda timed out
// or crashed) is considered dead after this long. Well above the 29 s
// Lambda timeout in serverless.yml.
const STALE_CLAIM_MS = 5 * 60 * 1000;

// Thrown when another delivery of the same event is still being processed.
// Answered with 409, so Stripe retries later instead of considering the event
// delivered while the other attempt may still fail.
export class WebhookEventBusyError extends Error {
    readonly statusCode = 409;
    constructor(eventId: string) {
        super(`Evento ${eventId} em processamento por outra entrega. Tente novamente.`);
    }
}

function isUniqueViolation(err: unknown): boolean {
    return (err as any)?.code === 'P2002';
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

        const user = await prisma.user.findUnique({ where: { id: userId }, include: { subscription: true } });
        if (!user) throw new Error('Usuário não encontrado.');

        // A subscriber changes plan on the existing subscription
        // (changeSubscriptionPlan). A second checkout would create a second
        // subscription, and the customer would pay for both.
        if (user.stripeSubscriptionId && user.subscription && PAID_STATUSES.has(user.subscription.status)) {
            throw new AppError('Você já tem uma assinatura ativa. Use a troca de plano.', 409, 'SUBSCRIPTION_EXISTS');
        }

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

        // A pending scheduled downgrade would keep the subscription going
        // after the period; drop it so the cancellation wins.
        await this.stripeProvider.releaseSchedule(
            await this.stripeProvider.retrieveSubscription(user.stripeSubscriptionId),
        );
        await this.stripeProvider.cancelSubscription(user.stripeSubscriptionId);

        const sub = await prisma.subscription.update({
            where: { userId },
            data: { cancelAtPeriodEnd: true },
        });
        await prisma.user.update({
            where: { id: userId },
            data: { scheduledPlan: null, scheduledPlanChangeAt: null },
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

    /**
     * Plan or billing-cycle change for a user who already has a paid
     * subscription, always on that same subscription:
     *  - upgrade (higher plan, or same plan with a longer cycle): applied now,
     *    with the prorated difference charged now;
     *  - downgrade to another paid plan or a shorter cycle: scheduled for the
     *    end of the current period (subscription schedule);
     *  - FREE: the subscription is canceled at the end of the period.
     */
    async changeSubscriptionPlan(userId: string, plan: string, billingCycle: string): Promise<PlanChangeResult> {
        const targetPlan = plan.toUpperCase();
        const targetCycle = billingCycle.toLowerCase();

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
        if (!user.stripeSubscriptionId) {
            throw new AppError('Você não tem uma assinatura ativa. Assine um plano pelo pagamento.', 409, 'NO_SUBSCRIPTION');
        }

        const subscription = await this.stripeProvider.retrieveSubscription(user.stripeSubscriptionId);
        if (!PAID_STATUSES.has(subscription.status)) {
            throw new AppError('Sua assinatura não está ativa. Assine um plano pelo pagamento.', 409, 'NO_SUBSCRIPTION');
        }

        if (targetPlan === 'FREE') {
            const { message } = await this.cancelSubscription(userId);
            console.log(`[change-plan] ${userId}: ${message}`);
            return { kind: 'cancel-scheduled', effectiveAt: new Date(getSubscriptionPeriod(subscription).end * 1000) };
        }

        const targetPrice = priceMap[targetPlan]?.[targetCycle];
        if (!targetPrice) throw new AppError('Plano ou ciclo de cobrança inválido.', 400, 'BAD_REQUEST');

        const item = subscription.items.data[0];
        const current = getPlanInfoByPriceId(item.price.id);

        // Choosing a paid plan means staying: undo a pending cancellation.
        if (subscription.cancel_at_period_end) {
            await this.stripeProvider.resumeSubscription(subscription.id);
        }

        // Same price as today: just drop whatever change was pending.
        if (item.price.id === targetPrice) {
            await this.cancelScheduledChange(userId);
            if (subscription.cancel_at_period_end) await this.syncSubscription(subscription.id, { userId });
            return { kind: 'noop' };
        }

        const isUpgrade = PLAN_RANK[targetPlan] > PLAN_RANK[current.plan]
            || (targetPlan === current.plan
                && (CYCLE_MONTHS[targetCycle] ?? 0) > (CYCLE_MONTHS[current.billingCycle ?? ''] ?? 0));

        if (isUpgrade) {
            await this.stripeProvider.releaseSchedule(subscription);
            try {
                await this.stripeProvider.upgradeSubscription(subscription.id, item.id, targetPrice);
            } catch (err: any) {
                if (err?.type === 'StripeCardError') {
                    throw new AppError('O pagamento da diferença foi recusado. Seu plano não mudou. Confira o cartão e tente de novo.', 402, 'PAYMENT_DECLINED');
                }
                throw err;
            }
            // Mirror it now, so the page shows the new plan right away. The
            // webhook that follows finds nothing left to change.
            await this.syncSubscription(subscription.id, { userId });
            await prisma.planEvent.create({
                data: { userId, fromPlan: user.plan, toPlan: targetPlan, eventType: 'upgrade', actorId: userId },
            });
            return { kind: 'upgraded', plan: targetPlan };
        }

        const schedule = await this.stripeProvider.scheduleSubscriptionPrice(subscription, targetPrice);
        if (subscription.cancel_at_period_end) await this.syncSubscription(subscription.id, { userId });
        const effectiveAt = new Date(schedule.phases[0].end_date * 1000);
        await prisma.user.update({
            where: { id: userId },
            data: { scheduledPlan: targetPlan as any, scheduledPlanChangeAt: effectiveAt },
        });
        await prisma.planEvent.create({
            data: {
                userId,
                fromPlan: user.plan,
                toPlan: targetPlan,
                eventType: 'downgrade',
                actorId: userId,
                metadata: { scheduledAt: effectiveAt.toISOString(), billingCycle: targetCycle },
            },
        });
        if (targetPlan !== user.plan) {
            await notifyPlanChanged(user, { fromPlan: user.plan, toPlan: targetPlan, kind: 'scheduled', effectiveAt });
        }
        return { kind: 'scheduled', plan: targetPlan, effectiveAt };
    }

    /**
     * Undoes a cancellation scheduled for the end of the period: the
     * subscription keeps renewing on its current plan. Nothing is charged now.
     */
    async resumeSubscription(userId: string): Promise<{ resumed: boolean }> {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
        if (!user.stripeSubscriptionId) {
            throw new AppError('Você não tem uma assinatura ativa. Assine um plano pelo pagamento.', 409, 'NO_SUBSCRIPTION');
        }

        const subscription = await this.stripeProvider.retrieveSubscription(user.stripeSubscriptionId);
        if (!PAID_STATUSES.has(subscription.status)) {
            throw new AppError('Sua assinatura já terminou. Assine um plano pelo pagamento.', 409, 'NO_SUBSCRIPTION');
        }
        if (!subscription.cancel_at_period_end) return { resumed: false };

        await this.stripeProvider.resumeSubscription(subscription.id);
        // Mirror it now, so the page drops the cancellation notice right away.
        await this.syncSubscription(subscription.id, { userId });
        await prisma.planEvent.create({
            data: { userId, fromPlan: user.plan, toPlan: user.plan, eventType: 'resume', actorId: userId },
        });
        return { resumed: true };
    }

    /** Drops a scheduled downgrade: the subscription keeps its current plan. */
    async cancelScheduledChange(userId: string) {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new AppError('Usuário não encontrado.', 404, 'NOT_FOUND');
        if (user.stripeSubscriptionId) {
            const subscription = await this.stripeProvider.retrieveSubscription(user.stripeSubscriptionId);
            await this.stripeProvider.releaseSchedule(subscription);
        }
        return prisma.user.update({
            where: { id: userId },
            data: { scheduledPlan: null, scheduledPlanChangeAt: null },
        });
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

        // Idempotency: claim the event atomically before processing it, so two
        // simultaneous deliveries of the same event can't both process it.
        const claim = await this.claimEvent(event);
        if (claim === 'done') {
            console.log(`Evento ${event.id} já foi processado. Ignorando.`);
            return { received: true };
        }
        if (claim === 'busy') {
            throw new WebhookEventBusyError(event.id);
        }

        console.log(`Processando Webhook: ${event.type}`);

        try {
            switch (event.type) {
                case 'checkout.session.completed': {
                    const session = event.data.object as Stripe.Checkout.Session;
                    const userId = session.client_reference_id;
                    if (userId && session.subscription) {
                        // The purchase e-mail below already tells the user about
                        // the new plan, so the generic "plan changed" one is skipped.
                        const synced = await this.syncSubscription(session.subscription as string, {
                            userId,
                            notifyPlanChange: false,
                            eventId: event.id,
                        });
                        if (synced) {
                            await notifyPurchaseConfirmed(synced.user, {
                                plan: synced.plan,
                                billingCycle: synced.billingCycle,
                                amount: typeof session.amount_total === 'number'
                                    ? formatMoney(session.amount_total, session.currency ?? 'brl')
                                    : null,
                                nextRenewal: synced.periodEnd,
                            }, { idempotencyKey: session.id });
                        }
                    }
                    break;
                }
                case 'customer.subscription.created':
                case 'customer.subscription.updated':
                case 'customer.subscription.deleted': {
                    const subscription = event.data.object as Stripe.Subscription;
                    await this.syncSubscription(subscription.id, { eventId: event.id });
                    break;
                }
                case 'invoice.payment_succeeded':
                case 'invoice.payment_failed': {
                    const invoice = event.data.object as Stripe.Invoice;
                    const subId = getInvoiceSubscriptionId(invoice);
                    const synced = subId ? await this.syncSubscription(subId, { eventId: event.id }) : null;
                    await this.notifyInvoice(event.type, invoice, synced);
                    break;
                }
            }
        } catch (err: any) {
            console.error(`Erro ao processar evento ${event.type}:`, err);
            // Release the claim so Stripe's retry can process the event again.
            await prisma.stripeEvent
                .deleteMany({ where: { id: event.id, processedAt: null } })
                .catch((e) => console.error(`Falha ao liberar o evento ${event.id}:`, e));
            throw err;
        }

        await prisma.stripeEvent.update({
            where: { id: event.id },
            data: { processedAt: new Date() },
        });

        return { received: true };
    }

    // Claims a webhook event for this delivery. 'claimed': process it now;
    // 'done': already processed, acknowledge; 'busy': another delivery is
    // processing it right now.
    private async claimEvent(event: Stripe.Event): Promise<'claimed' | 'done' | 'busy'> {
        try {
            await prisma.stripeEvent.create({
                data: { id: event.id, type: event.type, claimedAt: new Date(), processedAt: null },
            });
            return 'claimed';
        } catch (err) {
            if (!isUniqueViolation(err)) throw err;
        }

        const existing = await prisma.stripeEvent.findUnique({ where: { id: event.id } });
        if (!existing) return 'busy'; // released by a failed attempt a moment ago: retry
        if (existing.processedAt) return 'done';

        // Take over a claim whose delivery died midway. Conditional on the
        // claim still being stale, so only one delivery can take it over.
        const { count } = await prisma.stripeEvent.updateMany({
            where: {
                id: event.id,
                processedAt: null,
                claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
            },
            data: { claimedAt: new Date() },
        });
        return count === 1 ? 'claimed' : 'busy';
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
            }, { idempotencyKey: `${invoice.id}:${invoice.attempt_count}` });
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
        }, { idempotencyKey: invoice.id });
    }

    // Mirrors the Stripe subscription into our DB. Returns the affected user
    // and resulting plan, or undefined when no user owns this subscription.
    //
    // Stripe delivers events concurrently and out of order. Each sync takes a
    // per-user lock and reads the subscription from Stripe while holding it,
    // so syncs of one user run one at a time, each one sees what the previous
    // one wrote, and the last to run always writes the newest Stripe state.
    private async syncSubscription(
        subscriptionId: string,
        // eventId: the webhook event being processed, the e-mail's idempotency key.
        options: { userId?: string; notifyPlanChange?: boolean; eventId?: string } = {},
    ) {
        const userId = options.userId ?? await this.findSubscriptionOwner(subscriptionId);
        if (!userId) {
            console.log(`Usuário não encontrado para subscription ${subscriptionId}`);
            return;
        }

        const result = await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'stripe-sync:' + userId}))`;

            const dbUser = await tx.user.findUnique({ where: { id: userId } });
            if (!dbUser) return;

            // Only a checkout (options.userId) moves a user to another
            // subscription. Events of an older subscription (e.g. it was
            // canceled after the user subscribed again) are ignored.
            if (!options.userId && dbUser.stripeSubscriptionId && dbUser.stripeSubscriptionId !== subscriptionId) {
                console.log(`Subscription ${subscriptionId} não é a atual do usuário ${userId}. Ignorando.`);
                return;
            }

            const stripeSubscription = await this.stripeProvider.retrieveSubscription(subscriptionId);

            const priceId = stripeSubscription.items.data[0]?.price.id;
            const { plan, billingCycle } = getPlanInfoByPriceId(priceId);
            const activePlan = PAID_STATUSES.has(stripeSubscription.status) ? plan : 'FREE';

            const { start, end } = getSubscriptionPeriod(stripeSubscription);
            const newPeriodStart = new Date(start * 1000);
            const newPeriodEnd = new Date(end * 1000);

            // Reset usage when the billing period rolls over.
            const cycleRolled = !dbUser.currentPeriodStart
                || newPeriodStart.getTime() > dbUser.currentPeriodStart.getTime();

            const updatedUser = await tx.user.update({
                where: { id: userId },
                data: {
                    currentPeriodStart: newPeriodStart,
                    currentPeriodEnd: newPeriodEnd,
                    ...(cycleRolled ? { monthlyUsage: 0 } : {}),
                    plan: activePlan as any,
                    stripeCustomerId: stripeSubscription.customer as string,
                    stripeSubscriptionId: subscriptionId,
                    // Stripe owns pending changes of a paid subscription: no
                    // schedule there means no scheduled downgrade here.
                    ...(stripeSubscription.schedule ? {} : { scheduledPlan: null, scheduledPlanChangeAt: null }),
                }
            });

            const subscriptionData = {
                status: stripeSubscription.status,
                priceId: priceId,
                billingCycle: billingCycle,
                currentPeriodEnd: newPeriodEnd,
                cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
            };
            await tx.subscription.upsert({
                where: { userId },
                create: { userId, ...subscriptionData },
                update: subscriptionData,
            });

            // A plan change within the same subscription (upgrade/downgrade in
            // the portal, or the subscription ended). A first sync of a new
            // subscription is a purchase, told by the checkout e-mail instead.
            const planChangedFrom = dbUser.stripeSubscriptionId === subscriptionId && dbUser.plan !== activePlan
                ? dbUser.plan
                : null;

            return { user: updatedUser, plan: activePlan, billingCycle, periodEnd: newPeriodEnd, planChangedFrom };
        }, { maxWait: 15_000, timeout: 20_000 });

        if (!result) return;

        // E-mail only after the transaction commits.
        if ((options.notifyPlanChange ?? true) && result.planChangedFrom) {
            await notifyPlanChanged(result.user, {
                fromPlan: result.planChangedFrom,
                toPlan: result.plan,
                kind: 'changed',
                effectiveAt: null,
            }, { idempotencyKey: options.eventId });
        }

        return result;
    }

    // The user a subscription belongs to: the one that has it as current
    // subscription or, before the checkout event links them (Stripe may send
    // customer.subscription.* first), the userId our checkout put in its
    // metadata, as long as that user has no subscription yet.
    private async findSubscriptionOwner(subscriptionId: string): Promise<string | undefined> {
        const owner = await prisma.user.findFirst({
            where: { stripeSubscriptionId: subscriptionId },
            select: { id: true },
        });
        if (owner) return owner.id;

        const stripeSubscription = await this.stripeProvider.retrieveSubscription(subscriptionId);
        const metadataUserId = stripeSubscription.metadata?.userId;
        if (!metadataUserId) return;

        const user = await prisma.user.findUnique({
            where: { id: metadataUserId },
            select: { id: true, stripeSubscriptionId: true },
        });
        if (!user) return;
        // A user already on another subscription is not moved by this event.
        if (user.stripeSubscriptionId && user.stripeSubscriptionId !== subscriptionId) return;
        return user.id;
    }
}

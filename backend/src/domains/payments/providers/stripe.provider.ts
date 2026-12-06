import Stripe from 'stripe';
import { env } from '../../../config/env.ts';

export class StripeProvider {
    private stripe: Stripe | null = null;

    constructor() {
        if (env.STRIPE_SECRET_KEY) {
            this.stripe = new Stripe(env.STRIPE_SECRET_KEY, {
                apiVersion: '2023-10-16' as any,
                appInfo: { name: 'MestreDocs SaaS' },
            });
        }
    }

    public isConfigured(): boolean {
        return this.stripe !== null;
    }

    // Cheapest authenticated call — used by the health check to confirm the
    // API key works and Stripe is reachable.
    async ping(): Promise<void> {
        await this.getClient().balance.retrieve();
    }

    public getClient(): Stripe {
        if (!this.stripe) {
            throw new Error('Stripe is not configured. STRIPE_SECRET_KEY is missing.');
        }
        return this.stripe;
    }

    async createCheckoutSession(args: {
        userId: string;
        priceId: string;
        successUrl: string;
        cancelUrl: string;
        customerId?: string | null;
        customerEmail?: string;
    }) {
        const stripe = this.getClient();

        const session = await stripe.checkout.sessions.create({
            mode: 'subscription',
            payment_method_types: ['card'],
            client_reference_id: args.userId,
            // Reuse existing customer if any; otherwise let Stripe create one and tie email
            ...(args.customerId
                ? { customer: args.customerId }
                : args.customerEmail ? { customer_email: args.customerEmail } : {}),
            line_items: [{ price: args.priceId, quantity: 1 }],
            subscription_data: {
                metadata: { userId: args.userId },
            },
            metadata: { userId: args.userId },
            success_url: args.successUrl,
            cancel_url: args.cancelUrl,
            allow_promotion_codes: true,
        });

        return session;
    }

    // Deletes the customer, which also cancels its subscriptions immediately.
    // Paid invoices stay in Stripe.
    async deleteCustomer(customerId: string): Promise<void> {
        await this.getClient().customers.del(customerId);
    }

    async cancelSubscription(subscriptionId: string) {
        const stripe = this.getClient();
        return stripe.subscriptions.update(subscriptionId, {
            cancel_at_period_end: true,
        });
    }

    async retrieveSubscription(subscriptionId: string) {
        const stripe = this.getClient();
        return stripe.subscriptions.retrieve(subscriptionId);
    }

    /**
     * Switches the subscription to another price right away (upgrade) and
     * charges the prorated difference now. If the charge fails, Stripe
     * rejects the update (StripeCardError) and the subscription is unchanged.
     * Also undoes a pending cancellation: upgrading means staying.
     */
    async upgradeSubscription(subscriptionId: string, itemId: string, priceId: string) {
        const stripe = this.getClient();
        return stripe.subscriptions.update(subscriptionId, {
            items: [{ id: itemId, price: priceId }],
            proration_behavior: 'always_invoice',
            payment_behavior: 'error_if_incomplete',
            cancel_at_period_end: false,
        });
    }

    /**
     * Schedules a switch to another price at the end of the current period
     * (downgrade), through a subscription schedule: the current phase keeps
     * the current price, the next one uses the new price, and then the
     * schedule releases the subscription. Nothing is charged or refunded now.
     */
    async scheduleSubscriptionPrice(subscription: Stripe.Subscription, priceId: string) {
        const stripe = this.getClient();
        const scheduleId = typeof subscription.schedule === 'string'
            ? subscription.schedule
            : subscription.schedule?.id;
        const schedule = scheduleId
            ? await stripe.subscriptionSchedules.retrieve(scheduleId)
            : await stripe.subscriptionSchedules.create({ from_subscription: subscription.id });

        const current = schedule.current_phase;
        const phase = schedule.phases.find((p) => p.start_date === current?.start_date) ?? schedule.phases[0];
        const currentPrice = phase.items[0].price;

        return stripe.subscriptionSchedules.update(schedule.id, {
            end_behavior: 'release',
            proration_behavior: 'none',
            phases: [
                {
                    items: [{ price: typeof currentPrice === 'string' ? currentPrice : currentPrice.id, quantity: 1 }],
                    start_date: phase.start_date,
                    end_date: phase.end_date,
                },
                { items: [{ price: priceId, quantity: 1 }], iterations: 1 } as any,
            ],
        });
    }

    /** Undoes a cancellation scheduled for the end of the period. */
    async resumeSubscription(subscriptionId: string) {
        return this.getClient().subscriptions.update(subscriptionId, { cancel_at_period_end: false });
    }

    /** Drops a pending scheduled change; the subscription keeps its current price. */
    async releaseSchedule(subscription: Stripe.Subscription) {
        const scheduleId = typeof subscription.schedule === 'string'
            ? subscription.schedule
            : subscription.schedule?.id;
        if (!scheduleId) return;
        await this.getClient().subscriptionSchedules.release(scheduleId);
    }

    /**
     * Creates (or reuses) a Stripe Customer for users that don't have one yet.
     * Useful before creating a portal session for users on FREE plan.
     */
    async ensureCustomer(args: { customerId?: string | null; email: string; name?: string; userId: string }) {
        const stripe = this.getClient();
        if (args.customerId) {
            try {
                const c = await stripe.customers.retrieve(args.customerId);
                if (!('deleted' in c) || !c.deleted) return c.id;
            } catch {
                // fall through to create
            }
        }
        const created = await stripe.customers.create({
            email: args.email,
            name: args.name,
            metadata: { userId: args.userId },
        });
        return created.id;
    }

    async createPortalSession(customerId: string, returnUrl: string) {
        const stripe = this.getClient();
        return stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: returnUrl,
        });
    }

    /**
     * Returns the default payment method (card) for a customer, or null.
     * Reads invoice_settings.default_payment_method first, then falls back to listing.
     */
    async getDefaultPaymentMethod(customerId: string) {
        const stripe = this.getClient();
        const customer = await stripe.customers.retrieve(customerId);
        if ('deleted' in customer && customer.deleted) return null;

        const defaultPmId = (customer as Stripe.Customer).invoice_settings?.default_payment_method;
        if (defaultPmId && typeof defaultPmId === 'string') {
            return stripe.paymentMethods.retrieve(defaultPmId);
        }

        const list = await stripe.paymentMethods.list({ customer: customerId, type: 'card', limit: 1 });
        return list.data[0] ?? null;
    }
}


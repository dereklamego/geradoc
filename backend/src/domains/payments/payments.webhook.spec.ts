// Integration tests for the Stripe webhook: idempotency, concurrent
// deliveries and event ordering. They need a real PostgreSQL (unique
// constraints, row updates and advisory locks are what is under test), so
// they only run when TEST_DATABASE_URL points to a disposable database with
// the migrations applied. Every table they touch is truncated between tests.
//
//   TEST_DATABASE_URL=postgresql://test:test@localhost:5432/geradoc_test npm test
//
// Stripe itself is faked in memory, but events are signed and verified with
// the real SDK, exactly as in production.
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';

vi.hoisted(() => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_webhook_spec';
});

vi.mock('../../shared/email/notifications.ts', () => ({
    notifyWelcome: vi.fn(),
    notifyPurchaseConfirmed: vi.fn(),
    notifyPaymentReceived: vi.fn(),
    notifyPaymentFailed: vi.fn(),
    notifyPlanChanged: vi.fn(),
}));

import Stripe from 'stripe';
import { prisma } from '../../shared/db/prisma.ts';
import { PaymentService } from './payments.service.ts';
import {
    notifyPurchaseConfirmed,
    notifyPlanChanged,
    notifyPaymentReceived,
} from '../../shared/email/notifications.ts';

const SECRET = 'whsec_webhook_spec';
// Test-mode price ids, the fallbacks in payments.service.ts.
const PRICE_PRO = 'price_1TLwd6A0OtV1xbr3fPfck816';
const PRICE_BUSINESS = 'price_1TLwfIA0OtV1xbr3sCGL32aT';

const DAY = 86_400;
const NOW = Math.floor(Date.now() / 1000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// In-memory Stripe: subscriptions keyed by id. retrieveSubscription reads the
// state at call time and then waits the next queued delay, like a slow
// network call that returns what was true when it was made.
class FakeStripe {
    readonly client = new Stripe('sk_test_fake_not_used');
    subs = new Map<string, any>();
    delays: number[] = [];
    failures = 0;

    readonly provider = {
        getClient: () => this.client,
        retrieveSubscription: async (id: string) => {
            if (this.failures > 0) {
                this.failures--;
                throw new Error('Stripe indisponível (simulado)');
            }
            const snapshot = structuredClone(this.subs.get(id));
            if (!snapshot) throw new Error(`No such subscription: ${id}`);
            await sleep(this.delays.shift() ?? 0);
            return snapshot;
        },
    };

    setSub(id: string, s: { userId: string; customer: string; price: string; status?: string; start?: number }) {
        const start = s.start ?? NOW;
        this.subs.set(id, {
            id,
            object: 'subscription',
            customer: s.customer,
            status: s.status ?? 'active',
            cancel_at_period_end: false,
            metadata: { userId: s.userId },
            items: {
                data: [{ price: { id: s.price }, current_period_start: start, current_period_end: start + 30 * DAY }],
            },
        });
    }
}

let fake: FakeStripe;
let service: PaymentService;
let seq = 0;

function event(type: string, object: any, id = `evt_spec_${++seq}`) {
    return { id, object: 'event', type, data: { object } };
}

function checkoutCompleted(userId: string, subId: string, customer: string) {
    return event('checkout.session.completed', {
        id: `cs_${subId}`,
        object: 'checkout.session',
        client_reference_id: userId,
        customer,
        subscription: subId,
        amount_total: 2990,
        currency: 'brl',
    });
}

function subscriptionEvent(type: string, subId: string) {
    return event(type, { ...fake.subs.get(subId) });
}

function invoicePaid(subId: string, customer: string, billingReason = 'subscription_update') {
    return event('invoice.payment_succeeded', {
        id: `in_${++seq}`,
        object: 'invoice',
        customer,
        billing_reason: billingReason,
        amount_paid: 4990,
        currency: 'brl',
        created: NOW,
        parent: { subscription_details: { subscription: subId } },
    });
}

// Delivers an event the way Stripe does: signed payload, raw body.
async function deliver(evt: object) {
    const payload = JSON.stringify(evt);
    const signature = fake.client.webhooks.generateTestHeaderString({ payload, secret: SECRET } as any);
    return service.handleWebhook(Buffer.from(payload), signature);
}

async function createUser(over: Partial<{ plan: any; stripeSubscriptionId: string; stripeCustomerId: string }> = {}) {
    return prisma.user.create({
        data: {
            email: `user${++seq}@spec.test`,
            name: 'Spec User',
            plan: 'FREE',
            currentPeriodStart: new Date((NOW - 40 * DAY) * 1000),
            ...over,
        },
    });
}

const reload = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });

const dbUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!dbUrl)('Stripe webhook (PostgreSQL)', () => {
    beforeAll(() => {
        // Never point this suite at a real database: it truncates tables.
        if (!/test/i.test(new URL(dbUrl!).pathname)) {
            throw new Error('TEST_DATABASE_URL must name a test database (e.g. geradoc_test).');
        }
    });

    beforeEach(async () => {
        await prisma.$executeRawUnsafe('TRUNCATE "StripeEvent", "Subscription", "PlanEvent", "User" CASCADE');
        vi.clearAllMocks();
        fake = new FakeStripe();
        service = new PaymentService(fake.provider as any);
    });

    afterAll(async () => {
        await prisma.$disconnect();
    });

    describe('idempotência', () => {
        it('processa uma vez o mesmo evento entregue duas vezes em sequência', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');

            await deliver(evt);
            await deliver(evt);

            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
            expect((await reload(user.id)).plan).toBe('PROFISSIONAL');
        });

        it('processa uma vez o mesmo evento entregue duas vezes ao mesmo tempo', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            fake.delays = [200, 200];
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');

            const results = await Promise.allSettled([deliver(evt), deliver(evt)]);

            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
            expect(results.some((r) => r.status === 'fulfilled')).toBe(true);
            // The losing delivery is told to retry later (non-2xx), never
            // acknowledged while the first one might still fail.
            for (const r of results) {
                if (r.status === 'rejected') expect(r.reason.statusCode).toBe(409);
            }
            // Stripe's retry, after the first delivery finished, is a no-op.
            await deliver(evt);
            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
        });

        it('libera o evento para nova tentativa quando o processamento falha', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            fake.failures = 1;
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');

            await expect(deliver(evt)).rejects.toThrow('Stripe indisponível');
            expect((await reload(user.id)).plan).toBe('FREE');

            await deliver(evt);
            expect((await reload(user.id)).plan).toBe('PROFISSIONAL');
            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
        });

        it('pede nova tentativa enquanto outra entrega está processando o evento', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');
            await prisma.stripeEvent.create({ data: { id: evt.id, type: evt.type, claimedAt: new Date(), processedAt: null } });

            await expect(deliver(evt)).rejects.toMatchObject({ statusCode: 409 });
            expect(notifyPurchaseConfirmed).not.toHaveBeenCalled();
        });

        it('retoma um evento cuja entrega anterior morreu no meio (Lambda encerrada)', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');
            await prisma.stripeEvent.create({
                data: { id: evt.id, type: evt.type, claimedAt: new Date(Date.now() - 10 * 60 * 1000), processedAt: null },
            });

            await deliver(evt);

            expect((await reload(user.id)).plan).toBe('PROFISSIONAL');
            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
        });

        it('trata como já processados os eventos gravados antes desta versão', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');
            // What the previous code inserted: only id and type.
            await prisma.$executeRaw`INSERT INTO "StripeEvent" ("id", "type") VALUES (${evt.id}, ${evt.type})`;

            await deliver(evt);

            expect(notifyPurchaseConfirmed).not.toHaveBeenCalled();
            expect((await reload(user.id)).plan).toBe('FREE');
        });
    });

    describe('compra: eventos simultâneos e fora de ordem', () => {
        it('checkout e subscription.updated ao mesmo tempo: um e-mail de compra e nenhum de mudança de plano', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            fake.delays = [150, 0];

            await Promise.all([
                deliver(checkoutCompleted(user.id, 'sub_a', 'cus_a')),
                sleep(50).then(() => deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'))),
            ]);

            expect((await reload(user.id)).plan).toBe('PROFISSIONAL');
            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
            expect(notifyPlanChanged).not.toHaveBeenCalled();
        });

        it('subscription.created antes do checkout já libera o plano, pelo userId nos metadados', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });

            await deliver(subscriptionEvent('customer.subscription.created', 'sub_a'));
            const afterCreated = await reload(user.id);
            expect(afterCreated.plan).toBe('PROFISSIONAL');
            expect(afterCreated.stripeSubscriptionId).toBe('sub_a');

            await deliver(checkoutCompleted(user.id, 'sub_a', 'cus_a'));
            await deliver(invoicePaid('sub_a', 'cus_a', 'subscription_create'));

            expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
            expect(notifyPlanChanged).not.toHaveBeenCalled();
            expect(notifyPaymentReceived).not.toHaveBeenCalled();
        });

        it('ignora evento de assinatura antiga depois que o usuário assinou de novo', async () => {
            const user = await createUser({ plan: 'PROFISSIONAL', stripeSubscriptionId: 'sub_new', stripeCustomerId: 'cus_a' });
            fake.setSub('sub_new', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            fake.setSub('sub_old', { userId: user.id, customer: 'cus_a', price: PRICE_PRO, status: 'canceled' });

            await deliver(subscriptionEvent('customer.subscription.deleted', 'sub_old'));

            const after = await reload(user.id);
            expect(after.plan).toBe('PROFISSIONAL');
            expect(after.stripeSubscriptionId).toBe('sub_new');
            expect(notifyPlanChanged).not.toHaveBeenCalled();
        });
    });

    describe('troca de plano: eventos simultâneos', () => {
        it('subscription.updated e invoice.payment_succeeded ao mesmo tempo: um único e-mail de mudança de plano', async () => {
            const user = await createUser({ plan: 'PROFISSIONAL', stripeSubscriptionId: 'sub_a', stripeCustomerId: 'cus_a' });
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_BUSINESS });
            fake.delays = [150, 150];

            await Promise.all([
                deliver(subscriptionEvent('customer.subscription.updated', 'sub_a')),
                deliver(invoicePaid('sub_a', 'cus_a')),
            ]);

            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');
            expect(notifyPlanChanged).toHaveBeenCalledTimes(1);
            expect(vi.mocked(notifyPlanChanged).mock.calls[0][1]).toMatchObject({ fromPlan: 'PROFISSIONAL', toPlan: 'EMPRESARIAL' });
        });

        it('uma leitura antiga e lenta da Stripe não sobrescreve um estado mais novo', async () => {
            const user = await createUser({ plan: 'PROFISSIONAL', stripeSubscriptionId: 'sub_a', stripeCustomerId: 'cus_a' });
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            fake.delays = [300, 0];

            // First event reads PRO and stalls; meanwhile the user upgrades
            // and a second event arrives.
            const slow = deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            await sleep(50);
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_BUSINESS });
            const fast = deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            await Promise.all([slow, fast]);

            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');
            expect(notifyPlanChanged).toHaveBeenCalledTimes(1);
        });
    });

    describe('status da assinatura', () => {
        it.each([
            ['active', 'PROFISSIONAL'],
            ['trialing', 'PROFISSIONAL'],
            ['past_due', 'PROFISSIONAL'], // grace period while Stripe retries
            ['canceled', 'FREE'],
            ['unpaid', 'FREE'],
            ['incomplete', 'FREE'],
            ['incomplete_expired', 'FREE'],
            ['paused', 'FREE'],
        ])('%s → %s', async (status, plan) => {
            const user = await createUser({ plan: 'PROFISSIONAL', stripeSubscriptionId: 'sub_a', stripeCustomerId: 'cus_a' });
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO, status });

            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));

            expect((await reload(user.id)).plan).toBe(plan);
        });
    });

    it('evento de assinatura sem usuário conhecido não falha e não é reprocessado', async () => {
        fake.setSub('sub_x', { userId: 'nao-existe', customer: 'cus_x', price: PRICE_PRO });
        const evt = subscriptionEvent('customer.subscription.updated', 'sub_x');

        await expect(deliver(evt)).resolves.toEqual({ received: true });
        const stored = await prisma.stripeEvent.findUnique({ where: { id: evt.id } });
        expect(stored).not.toBeNull();
    });
});

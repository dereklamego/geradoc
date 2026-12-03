// Integration tests for the Stripe webhook (idempotency, concurrent
// deliveries, event ordering) and for plan changes of an existing
// subscription. They need a real PostgreSQL (unique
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
import { syncBilling } from '../../shared/billing/billing.service.ts';
import {
    notifyPurchaseConfirmed,
    notifyPlanChanged,
    notifyPaymentReceived,
} from '../../shared/email/notifications.ts';

const SECRET = 'whsec_webhook_spec';
// Test-mode price ids, the fallbacks in payments.service.ts.
const PRICE_PRO = 'price_1TLwd6A0OtV1xbr3fPfck816';
const PRICE_BUSINESS = 'price_1TLwfIA0OtV1xbr3sCGL32aT';
const PRICE_PRO_YEARLY = 'price_1TLwpUA0OtV1xbr3t4vyqNFS';
const PRICE_BUSINESS_YEARLY = 'price_1TLwqjA0OtV1xbr31QwZ2vMr';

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
    declineNextCharge = false;
    // Price each subscription switches to when its period ends (schedule).
    pending = new Map<string, string>();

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
        upgradeSubscription: async (id: string, _itemId: string, price: string) => {
            if (this.declineNextCharge) {
                this.declineNextCharge = false;
                throw Object.assign(new Error('Your card was declined.'), { type: 'StripeCardError' });
            }
            const sub = this.subs.get(id);
            sub.items.data[0].price.id = price;
            sub.cancel_at_period_end = false;
            return structuredClone(sub);
        },
        scheduleSubscriptionPrice: async (subscription: any, price: string) => {
            const sub = this.subs.get(subscription.id);
            sub.schedule = `sched_${subscription.id}`;
            this.pending.set(subscription.id, price);
            return { id: sub.schedule, phases: [{ end_date: sub.items.data[0].current_period_end }] };
        },
        releaseSchedule: async (subscription: any) => {
            const sub = this.subs.get(subscription.id);
            if (sub) sub.schedule = null;
            this.pending.delete(subscription.id);
        },
        resumeSubscription: async (id: string) => {
            this.subs.get(id).cancel_at_period_end = false;
        },
        cancelSubscription: async (id: string) => {
            this.subs.get(id).cancel_at_period_end = true;
        },
    };

    priceOf(id: string): string {
        return this.subs.get(id).items.data[0].price.id;
    }

    // Stripe moving to the next period: a scheduled price takes effect and
    // the schedule is released.
    renew(id: string) {
        const sub = this.subs.get(id);
        const item = sub.items.data[0];
        item.current_period_start = item.current_period_end;
        item.current_period_end += 30 * DAY;
        const next = this.pending.get(id);
        if (next) item.price.id = next;
        this.pending.delete(id);
        sub.schedule = null;
    }

    setSub(id: string, s: { userId: string; customer: string; price: string; status?: string; start?: number }) {
        const start = s.start ?? NOW;
        this.subs.set(id, {
            id,
            object: 'subscription',
            customer: s.customer,
            status: s.status ?? 'active',
            cancel_at_period_end: false,
            schedule: null,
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

    describe('chave de idempotência dos e-mails (Resend)', () => {
        // If the Lambda dies after sending an e-mail but before marking the
        // event processed, Stripe's retry sends it again: the same key makes
        // Resend drop the copy.
        it('compra: a chave é a sessão de checkout, igual na nova tentativa', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            const evt = checkoutCompleted(user.id, 'sub_a', 'cus_a');
            await deliver(evt);
            await prisma.stripeEvent.update({
                where: { id: evt.id },
                data: { processedAt: null, claimedAt: new Date(Date.now() - 10 * 60 * 1000) },
            });

            await deliver(evt);

            const keys = vi.mocked(notifyPurchaseConfirmed).mock.calls.map((c) => c[2]);
            expect(keys).toEqual([{ idempotencyKey: 'cs_sub_a' }, { idempotencyKey: 'cs_sub_a' }]);
        });

        it('pagamento: a chave é a fatura; mudança de plano: a chave é o evento', async () => {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
            await deliver(checkoutCompleted(user.id, 'sub_a', 'cus_a'));
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_BUSINESS });

            const updated = subscriptionEvent('customer.subscription.updated', 'sub_a');
            await deliver(updated);
            const invoice = invoicePaid('sub_a', 'cus_a');
            await deliver(invoice);

            expect(vi.mocked(notifyPlanChanged).mock.calls[0][2]).toEqual({ idempotencyKey: (updated as any).id });
            expect(vi.mocked(notifyPaymentReceived).mock.calls[0][2])
                .toEqual({ idempotencyKey: (invoice as any).data.object.id });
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

    it('subscription.created que chega logo depois do checkout reconhece a mesma assinatura', async () => {
        const user = await createUser();
        fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price: PRICE_PRO });
        const logs = vi.spyOn(console, 'log');
        // created: misses the user by subscription id, then its Stripe read
        // is slow; the checkout links the user meanwhile.
        fake.delays = [200, 0];

        await Promise.all([
            deliver(subscriptionEvent('customer.subscription.created', 'sub_a')),
            sleep(30).then(() => deliver(checkoutCompleted(user.id, 'sub_a', 'cus_a'))),
        ]);

        expect(logs.mock.calls.flat().join('\n')).not.toContain('Usuário não encontrado');
        expect(notifyPurchaseConfirmed).toHaveBeenCalledTimes(1);
        expect(notifyPlanChanged).not.toHaveBeenCalled();
        logs.mockRestore();
    });

    describe('troca de plano de quem já assina', () => {
        // A user who bought PROFISSIONAL monthly through the checkout.
        async function subscriber(price = PRICE_PRO) {
            const user = await createUser();
            fake.setSub('sub_a', { userId: user.id, customer: 'cus_a', price });
            await deliver(checkoutCompleted(user.id, 'sub_a', 'cus_a'));
            vi.clearAllMocks();
            return user;
        }

        it('recusa um segundo checkout para quem tem assinatura ativa', async () => {
            const user = await subscriber();
            await expect(service.createCheckoutSession(user.id, 'EMPRESARIAL', 'monthly'))
                .rejects.toMatchObject({ statusCode: 409 });
        });

        it('upgrade: troca o preço na mesma assinatura na hora, com um único e-mail', async () => {
            const user = await subscriber();

            const result = await service.changeSubscriptionPlan(user.id, 'EMPRESARIAL', 'monthly');

            expect(result).toEqual({ kind: 'upgraded', plan: 'EMPRESARIAL' });
            expect(fake.priceOf('sub_a')).toBe(PRICE_BUSINESS);
            expect(fake.subs.size).toBe(1);
            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');

            // The webhooks Stripe sends for the change find nothing left to do.
            await Promise.all([
                deliver(subscriptionEvent('customer.subscription.updated', 'sub_a')),
                deliver(invoicePaid('sub_a', 'cus_a')),
            ]);
            expect(notifyPlanChanged).toHaveBeenCalledTimes(1);
            expect(vi.mocked(notifyPlanChanged).mock.calls[0][1]).toMatchObject({ fromPlan: 'PROFISSIONAL', toPlan: 'EMPRESARIAL', kind: 'changed' });
        });

        it('upgrade com cartão recusado: 402, plano e preço não mudam', async () => {
            const user = await subscriber();
            fake.declineNextCharge = true;

            await expect(service.changeSubscriptionPlan(user.id, 'EMPRESARIAL', 'monthly'))
                .rejects.toMatchObject({ statusCode: 402 });

            expect(fake.priceOf('sub_a')).toBe(PRICE_PRO);
            expect((await reload(user.id)).plan).toBe('PROFISSIONAL');
            expect(notifyPlanChanged).not.toHaveBeenCalled();
        });

        it('mensal → anual do mesmo plano é upgrade, sem e-mail de mudança de plano', async () => {
            const user = await subscriber();

            const result = await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'yearly');

            expect(result.kind).toBe('upgraded');
            expect(fake.priceOf('sub_a')).toBe(PRICE_PRO_YEARLY);
            expect(notifyPlanChanged).not.toHaveBeenCalled();
        });

        it('downgrade: agenda para o fim do período e só troca quando a Stripe renova', async () => {
            const user = await subscriber(PRICE_BUSINESS);

            const result = await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');

            const periodEnd = new Date(fake.subs.get('sub_a').items.data[0].current_period_end * 1000);
            expect(result).toEqual({ kind: 'scheduled', plan: 'PROFISSIONAL', effectiveAt: periodEnd });
            expect(fake.priceOf('sub_a')).toBe(PRICE_BUSINESS);
            let current = await reload(user.id);
            expect(current.plan).toBe('EMPRESARIAL');
            expect(current.scheduledPlan).toBe('PROFISSIONAL');
            expect(current.scheduledPlanChangeAt).toEqual(periodEnd);
            expect(notifyPlanChanged).toHaveBeenCalledTimes(1);
            expect(vi.mocked(notifyPlanChanged).mock.calls[0][1]).toMatchObject({ kind: 'scheduled' });

            // Stripe confirms the schedule: nothing changes yet.
            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            current = await reload(user.id);
            expect(current.plan).toBe('EMPRESARIAL');
            expect(current.scheduledPlan).toBe('PROFISSIONAL');

            // The period ends: Stripe switches the price and the webhook follows.
            fake.renew('sub_a');
            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            current = await reload(user.id);
            expect(current.plan).toBe('PROFISSIONAL');
            expect(current.scheduledPlan).toBeNull();
            expect(current.monthlyUsage).toBe(0);
            expect(notifyPlanChanged).toHaveBeenCalledTimes(2);
            expect(vi.mocked(notifyPlanChanged).mock.calls[1][1]).toMatchObject({ fromPlan: 'EMPRESARIAL', toPlan: 'PROFISSIONAL', kind: 'changed' });
        });

        it('cancelar o downgrade agendado mantém o plano depois da renovação', async () => {
            const user = await subscriber(PRICE_BUSINESS);
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');

            await service.cancelScheduledChange(user.id);

            expect(fake.subs.get('sub_a').schedule).toBeNull();
            expect((await reload(user.id)).scheduledPlan).toBeNull();
            fake.renew('sub_a');
            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');
        });

        it('upgrade depois de um downgrade agendado descarta o agendamento', async () => {
            const user = await subscriber(PRICE_BUSINESS);
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');

            const result = await service.changeSubscriptionPlan(user.id, 'EMPRESARIAL', 'yearly');

            expect(result.kind).toBe('upgraded');
            expect(fake.subs.get('sub_a').schedule).toBeNull();
            expect(fake.priceOf('sub_a')).toBe(PRICE_BUSINESS_YEARLY);
            const current = await reload(user.id);
            expect(current.plan).toBe('EMPRESARIAL');
            expect(current.scheduledPlan).toBeNull();

            // A second downgrade replaces the scheduled one instead of stacking.
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'yearly');
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');
            expect(fake.pending.get('sub_a')).toBe(PRICE_PRO);
            expect((await reload(user.id)).scheduledPlan).toBe('PROFISSIONAL');
        });

        it('ir para o Gratuito cancela no fim do período, descartando downgrade agendado', async () => {
            const user = await subscriber(PRICE_BUSINESS);
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');

            const result = await service.changeSubscriptionPlan(user.id, 'FREE', 'monthly');

            expect(result.kind).toBe('cancel-scheduled');
            expect(fake.subs.get('sub_a').cancel_at_period_end).toBe(true);
            expect(fake.subs.get('sub_a').schedule).toBeNull();
            const current = await reload(user.id);
            expect(current.plan).toBe('EMPRESARIAL');
            expect(current.scheduledPlan).toBeNull();
        });

        it('escolher um plano pago desfaz um cancelamento agendado', async () => {
            const user = await subscriber();
            await service.changeSubscriptionPlan(user.id, 'FREE', 'monthly');

            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');

            expect(fake.subs.get('sub_a').cancel_at_period_end).toBe(false);
            const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId: user.id } });
            expect(sub.cancelAtPeriodEnd).toBe(false);
        });

        it('manter assinatura desfaz o cancelamento no mesmo plano e continua renovando', async () => {
            const user = await subscriber(PRICE_BUSINESS);
            await service.cancelSubscription(user.id);

            expect(await service.resumeSubscription(user.id)).toEqual({ resumed: true });

            expect(fake.subs.get('sub_a').cancel_at_period_end).toBe(false);
            expect(fake.priceOf('sub_a')).toBe(PRICE_BUSINESS);
            expect(fake.subs.size).toBe(1);
            const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId: user.id } });
            expect(sub.cancelAtPeriodEnd).toBe(false);
            const events = await prisma.planEvent.findMany({ where: { userId: user.id, eventType: 'resume' } });
            expect(events).toHaveLength(1);

            // The webhook that follows finds nothing to change, and the
            // subscription renews on the same plan.
            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            fake.renew('sub_a');
            await deliver(subscriptionEvent('customer.subscription.updated', 'sub_a'));
            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');
            expect(notifyPlanChanged).toHaveBeenCalledTimes(1); // only the cancellation e-mail
        });

        it('manter assinatura sem cancelamento pendente não muda nada', async () => {
            const user = await subscriber();

            expect(await service.resumeSubscription(user.id)).toEqual({ resumed: false });

            expect(await prisma.planEvent.count({ where: { userId: user.id, eventType: 'resume' } })).toBe(0);
        });

        it('manter assinatura que já terminou: 409, deve assinar de novo', async () => {
            const user = await subscriber();
            await service.cancelSubscription(user.id);
            fake.subs.get('sub_a').status = 'canceled';

            await expect(service.resumeSubscription(user.id)).rejects.toMatchObject({ statusCode: 409 });

            const noSub = await createUser();
            await expect(service.resumeSubscription(noSub.id)).rejects.toMatchObject({ statusCode: 409 });
        });

        it('syncBilling não aplica sozinho uma troca agendada de quem assina pela Stripe', async () => {
            const user = await subscriber(PRICE_BUSINESS);
            await service.changeSubscriptionPlan(user.id, 'PROFISSIONAL', 'monthly');
            await prisma.user.update({ where: { id: user.id }, data: { scheduledPlanChangeAt: new Date(Date.now() - 1000) } });

            await syncBilling(await reload(user.id));

            expect((await reload(user.id)).plan).toBe('EMPRESARIAL');
        });

        it('quem não tem assinatura recebe 409 e deve usar o checkout', async () => {
            const user = await createUser();
            await expect(service.changeSubscriptionPlan(user.id, 'EMPRESARIAL', 'monthly'))
                .rejects.toMatchObject({ statusCode: 409 });
        });
    });
});

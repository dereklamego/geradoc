// Integration tests for sign-up, e-mail confirmation, password recovery and
// change, ending sessions and deleting the account. They run the real app
// against a disposable PostgreSQL (TEST_DATABASE_URL, see
// payments.stripe.spec.ts); e-mail delivery is captured instead of sent.
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock('../../shared/email/email.service.ts', () => ({
    sendEmail: vi.fn(async (m: { to: string; subject: string; text: string }) => {
        sent.push(m);
        return true;
    }),
}));

import { buildApp } from '../../app.ts';
import { env } from '../../config/env.ts';
import { prisma } from '../../shared/db/prisma.ts';
import { AccountService } from './account.service.ts';
import { hashToken } from './auth-tokens.ts';

const dbUrl = process.env.TEST_DATABASE_URL;

let app: FastifyInstance;
const COOKIE = env.AUTH_COOKIE_NAME;

function sessionOf(res: { cookies: { name: string; value: string }[] }): string {
    const c = res.cookies.find((x) => x.name === COOKIE && x.value);
    if (!c) throw new Error('no session cookie');
    return c.value;
}

// Link token from the last e-mail sent to `to` whose text contains `path`.
function linkFromEmail(to: string, path: string): string {
    const mail = [...sent].reverse().find((m) => m.to === to && m.text.includes(path));
    if (!mail) throw new Error(`no e-mail with ${path} to ${to}`);
    const url = mail.text.match(new RegExp(`https?://\\S*${path}\\?token=(\\S+)`));
    return decodeURIComponent(url![1]);
}

const post = (url: string, payload?: object, session?: string) =>
    app.inject({ method: 'POST', url: `/api${url}`, payload, cookies: session ? { [COOKIE]: session } : {} });
const get = (url: string, session: string) =>
    app.inject({ method: 'GET', url: `/api${url}`, cookies: { [COOKIE]: session } });

async function register(email = 'ana@exemplo.com', password = 'senha-forte-1') {
    const res = await post('/auth/register', { name: 'Ana Souza', email, password, acceptTerms: true });
    expect(res.statusCode).toBe(201);
    return sessionOf(res);
}

async function login(email: string, password: string) {
    return post('/auth/login', { email, password });
}

describe.skipIf(!dbUrl)('Conta: cadastro, e-mail, senha e exclusão (PostgreSQL)', () => {
    beforeAll(async () => {
        if (!/test/i.test(new URL(dbUrl!).pathname)) {
            throw new Error('TEST_DATABASE_URL must name a test database (e.g. geradoc_test).');
        }
        env.TURNSTILE_SECRET_KEY = undefined;
        app = await buildApp();
        await app.ready();
    });

    beforeEach(async () => {
        await prisma.$executeRawUnsafe(
            'TRUNCATE "AuthToken", "Client", "Service", "Subscription", "PlanEvent", "RateLimit", "User" CASCADE',
        );
        sent.length = 0;
    });

    afterAll(async () => {
        await app?.close();
        await prisma.$disconnect();
    });

    describe('cadastro', () => {
        it('guarda o e-mail em minúsculas, registra o aceite e envia o link de confirmação', async () => {
            const session = await register('  Ana@Exemplo.COM ');
            const user = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@exemplo.com' } });
            expect(user.emailVerifiedAt).toBeNull();
            expect(user.termsAcceptedAt).not.toBeNull();
            expect(user.termsVersion).toBeTruthy();
            expect(linkFromEmail('ana@exemplo.com', '/confirmar-email')).toBeTruthy();

            const me = (await get('/auth/me', session)).json();
            expect(me).toMatchObject({ emailVerified: false, hasPassword: true });
        });

        it('exige o aceite dos termos', async () => {
            const res = await post('/auth/register', { name: 'Ana', email: 'ana@exemplo.com', password: 'senha-forte-1' });
            expect(res.statusCode).toBe(400);
            expect(res.json().message).toMatch(/Termos/);
            expect(await prisma.user.count()).toBe(0);
        });

        it('recusa nome em branco e senha acima de 128 caracteres', async () => {
            const blank = await post('/auth/register', { name: '   ', email: 'a@exemplo.com', password: 'senha-forte-1', acceptTerms: true });
            expect(blank.statusCode).toBe(400);
            const huge = await post('/auth/register', { name: 'Ana', email: 'a@exemplo.com', password: 'x'.repeat(129), acceptTerms: true });
            expect(huge.statusCode).toBe(400);
            expect(await prisma.user.count()).toBe(0);
        });

        it('responde 409 para e-mail já cadastrado, mesmo com outra caixa', async () => {
            await register('ana@exemplo.com');
            const res = await post('/auth/register', { name: 'Outra', email: 'ANA@exemplo.com', password: 'senha-forte-1', acceptTerms: true });
            expect(res.statusCode).toBe(409);
            expect(res.json().code).toBe('EMAIL_TAKEN');
        });

        it('aceita login com o e-mail em outra caixa', async () => {
            await register('ana@exemplo.com', 'senha-forte-1');
            expect((await login(' ANA@exemplo.com', 'senha-forte-1')).statusCode).toBe(200);
        });
    });

    describe('confirmação de e-mail', () => {
        it('bloqueia o checkout até confirmar, e o link vale uma vez só', async () => {
            const session = await register();
            const blocked = await post('/payments/create-checkout-session', { plan: 'PROFISSIONAL', billingCycle: 'monthly' }, session);
            expect(blocked.statusCode).toBe(403);
            expect(blocked.json().code).toBe('EMAIL_NOT_VERIFIED');

            const token = linkFromEmail('ana@exemplo.com', '/confirmar-email');
            expect((await post('/auth/verify-email', { token })).statusCode).toBe(200);
            expect((await get('/auth/me', session)).json().emailVerified).toBe(true);

            const again = await post('/auth/verify-email', { token });
            expect(again.statusCode).toBe(400);
            expect(again.json().code).toBe('INVALID_TOKEN');
        });

        it('recusa link expirado e link inventado', async () => {
            await register();
            const token = linkFromEmail('ana@exemplo.com', '/confirmar-email');
            await prisma.authToken.update({ where: { tokenHash: hashToken(token) }, data: { expiresAt: new Date(Date.now() - 1000) } });
            expect((await post('/auth/verify-email', { token })).statusCode).toBe(400);
            expect((await post('/auth/verify-email', { token: 'inventado' })).statusCode).toBe(400);
            const user = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@exemplo.com' } });
            expect(user.emailVerifiedAt).toBeNull();
        });
    });

    describe('esqueci a senha', () => {
        it('responde igual para e-mail sem conta, sem enviar nada', async () => {
            const res = await post('/auth/forgot-password', { email: 'ninguem@exemplo.com' });
            expect(res.statusCode).toBe(200);
            expect(sent).toHaveLength(0);
        });

        it('redefine a senha, encerra as sessões, confirma o e-mail e invalida o link', async () => {
            const oldSession = await register('ana@exemplo.com', 'senha-antiga');
            expect((await post('/auth/forgot-password', { email: 'Ana@exemplo.com' })).statusCode).toBe(200);
            const token = linkFromEmail('ana@exemplo.com', '/redefinir-senha');

            expect((await post('/auth/reset-password', { token, password: 'senha-nova-1' })).statusCode).toBe(200);

            expect((await get('/auth/me', oldSession)).statusCode).toBe(401);
            expect((await login('ana@exemplo.com', 'senha-antiga')).statusCode).toBe(401);
            expect((await login('ana@exemplo.com', 'senha-nova-1')).statusCode).toBe(200);
            const user = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@exemplo.com' } });
            expect(user.emailVerifiedAt).not.toBeNull();
            expect(sent.some((m) => m.subject.includes('senha') && m.subject.includes('alterada'))).toBe(true);

            expect((await post('/auth/reset-password', { token, password: 'outra-senha-1' })).statusCode).toBe(400);
        });

        it('um pedido novo invalida o link anterior', async () => {
            await register();
            await post('/auth/forgot-password', { email: 'ana@exemplo.com' });
            const first = linkFromEmail('ana@exemplo.com', '/redefinir-senha');
            await post('/auth/forgot-password', { email: 'ana@exemplo.com' });
            const second = linkFromEmail('ana@exemplo.com', '/redefinir-senha');
            expect(second).not.toBe(first);
            expect((await post('/auth/reset-password', { token: first, password: 'senha-nova-1' })).statusCode).toBe(400);
            expect((await post('/auth/reset-password', { token: second, password: 'senha-nova-1' })).statusCode).toBe(200);
        });

        it('limita os pedidos por e-mail', async () => {
            await register();
            for (let i = 0; i < 3; i++) await post('/auth/forgot-password', { email: 'ana@exemplo.com' });
            expect((await post('/auth/forgot-password', { email: 'ana@exemplo.com' })).statusCode).toBe(429);
        });
    });

    describe('troca de senha logado', () => {
        it('senha atual errada responde 400 (não 401) e não muda nada', async () => {
            const session = await register('ana@exemplo.com', 'senha-antiga');
            const res = await post('/auth/change-password', { currentPassword: 'errada', newPassword: 'senha-nova-1' }, session);
            expect(res.statusCode).toBe(400);
            expect(res.json().code).toBe('INVALID_PASSWORD');
            expect((await get('/auth/me', session)).statusCode).toBe(200);
        });

        it('troca a senha, mantém esta sessão e encerra as outras', async () => {
            const thisDevice = await register('ana@exemplo.com', 'senha-antiga');
            const otherDevice = sessionOf(await login('ana@exemplo.com', 'senha-antiga'));

            const res = await post('/auth/change-password', { currentPassword: 'senha-antiga', newPassword: 'senha-nova-1' }, thisDevice);
            expect(res.statusCode).toBe(200);
            const renewed = sessionOf(res);

            expect((await get('/auth/me', renewed)).statusCode).toBe(200);
            expect((await get('/auth/me', thisDevice)).statusCode).toBe(401);
            expect((await get('/auth/me', otherDevice)).statusCode).toBe(401);
            expect((await login('ana@exemplo.com', 'senha-nova-1')).statusCode).toBe(200);
        });
    });

    it('sair de todos os dispositivos encerra todas as sessões', async () => {
        const a = await register('ana@exemplo.com', 'senha-forte-1');
        const b = sessionOf(await login('ana@exemplo.com', 'senha-forte-1'));
        expect((await post('/auth/logout-all', undefined, a)).statusCode).toBe(204);
        expect((await get('/auth/me', a)).statusCode).toBe(401);
        expect((await get('/auth/me', b)).statusCode).toBe(401);
    });

    describe('exclusão da conta', () => {
        it('com a senha errada não apaga nada', async () => {
            const session = await register();
            const res = await app.inject({
                method: 'DELETE', url: '/api/auth/account', payload: { password: 'errada' }, cookies: { [COOKIE]: session },
            });
            expect(res.statusCode).toBe(400);
            expect(await prisma.user.count()).toBe(1);
        });

        it('apaga a conta e os dados dela, encerra a sessão e avisa por e-mail', async () => {
            const session = await register('ana@exemplo.com', 'senha-forte-1');
            const user = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@exemplo.com' } });
            await prisma.client.create({ data: { userId: user.id, name: 'Cliente X', type: 'PF', document: '', phone: '', address: '' } });
            await prisma.service.create({ data: { userId: user.id, name: 'Serviço Y', default_price: 10, default_warranty_months: 0 } });
            const other = await register('bia@exemplo.com', 'senha-forte-1');

            const res = await app.inject({
                method: 'DELETE', url: '/api/auth/account', payload: { password: 'senha-forte-1' }, cookies: { [COOKIE]: session },
            });
            expect(res.statusCode).toBe(204);

            expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
            expect(await prisma.client.count({ where: { userId: user.id } })).toBe(0);
            expect(await prisma.service.count({ where: { userId: user.id } })).toBe(0);
            expect(await prisma.authToken.count({ where: { userId: user.id } })).toBe(0);
            expect((await get('/auth/me', session)).statusCode).toBe(401);
            expect((await get('/auth/me', other)).statusCode).toBe(200);
            expect(sent.some((m) => m.to === 'ana@exemplo.com' && m.subject.includes('excluída'))).toBe(true);
        });

        it('cancela a cobrança antes; se a Stripe falhar, não apaga nada', async () => {
            await register();
            const user = await prisma.user.update({ where: { email: 'ana@exemplo.com' }, data: { stripeCustomerId: 'cus_x' } });

            const down = new AccountService({
                isConfigured: () => true,
                deleteCustomer: vi.fn().mockRejectedValue(new Error('Stripe fora do ar')),
            });
            await expect(down.deleteAccount(user.id, { password: 'senha-forte-1' })).rejects.toMatchObject({ statusCode: 502 });
            expect(await prisma.user.count()).toBe(1);

            const deleteCustomer = vi.fn().mockResolvedValue(undefined);
            await new AccountService({ isConfigured: () => true, deleteCustomer }).deleteAccount(user.id, { password: 'senha-forte-1' });
            expect(deleteCustomer).toHaveBeenCalledWith('cus_x');
            expect(await prisma.user.count()).toBe(0);
        });

        it('segue quando o cliente já não existe na Stripe', async () => {
            await register();
            const user = await prisma.user.update({ where: { email: 'ana@exemplo.com' }, data: { stripeCustomerId: 'cus_gone' } });
            const missing = Object.assign(new Error('No such customer'), { code: 'resource_missing' });
            await new AccountService({ isConfigured: () => true, deleteCustomer: vi.fn().mockRejectedValue(missing) })
                .deleteAccount(user.id, { password: 'senha-forte-1' });
            expect(await prisma.user.count()).toBe(0);
        });
    });
});

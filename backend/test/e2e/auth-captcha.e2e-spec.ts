import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

// Database mocked: these tests only check that sign-up is gated by Turnstile.
vi.mock('../../src/shared/db/prisma.js', () => ({
    prisma: {
        rateLimit: {
            deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
            upsert: vi.fn().mockResolvedValue({ count: 1, expiresAt: new Date(Date.now() + 60_000) }),
        },
        // Confirmation link of the welcome e-mail.
        authToken: {
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
            create: vi.fn().mockResolvedValue({}),
        },
        user: {
            findUnique: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockImplementation(({ data }: any) =>
                Promise.resolve({ id: 'user-captcha', role: 'USER', plan: 'FREE', ...data }),
            ),
        },
    },
}));

import { buildApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/shared/db/prisma.js';

let app: FastifyInstance;
const realFetch = globalThis.fetch;
const body = { name: 'Bot', email: 'bot@exemplo.com', password: 'segredo123', acceptTerms: true };

describe('Cadastro com Turnstile', () => {
    beforeAll(async () => {
        app = await buildApp();
        await app.ready();
    });

    afterAll(async () => {
        env.TURNSTILE_SECRET_KEY = undefined;
        env.TURNSTILE_SITE_KEY = undefined;
        vi.unstubAllGlobals();
        await app.close();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        env.TURNSTILE_SECRET_KEY = 'secret_test';
        env.TURNSTILE_SITE_KEY = 'site_test';
        // Only Cloudflare is faked; anything else (e.g. e-mail) goes through.
        vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
            if (!String(url).includes('challenges.cloudflare.com')) return realFetch(url, init);
            const token = (init?.body as URLSearchParams).get('response');
            return Promise.resolve(new Response(JSON.stringify({ success: token === 'humano' })));
        }));
    });

    it('expõe a site key em /auth/config', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/auth/config' });
        expect(res.json().turnstileSiteKey).toBe('site_test');
    });

    it('recusa o cadastro sem token, sem criar usuário', async () => {
        const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: body });
        expect(res.statusCode).toBe(400);
        expect(res.json().code).toBe('CAPTCHA_FAILED');
        expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('recusa o cadastro com token inválido', async () => {
        const res = await app.inject({
            method: 'POST', url: '/api/auth/register', payload: { ...body, captchaToken: 'robo' },
        });
        expect(res.statusCode).toBe(400);
        expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('cria a conta com token válido', async () => {
        const res = await app.inject({
            method: 'POST', url: '/api/auth/register', payload: { ...body, captchaToken: 'humano' },
        });
        expect(res.statusCode).toBe(201);
        expect(prisma.user.create).toHaveBeenCalledTimes(1);
    });

    it('sem Turnstile configurado, o cadastro segue sem token', async () => {
        env.TURNSTILE_SECRET_KEY = undefined;
        const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: body });
        expect(res.statusCode).toBe(201);
        const config = await app.inject({ method: 'GET', url: '/api/auth/config' });
        expect(config.json().turnstileSiteKey).toBeNull();
    });
});

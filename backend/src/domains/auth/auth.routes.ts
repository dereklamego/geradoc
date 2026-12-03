import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { User } from '@prisma/client';
import { AuthRepository } from './auth.repository.ts';
import { AuthService } from './auth.service.ts';
import { changePlan, cancelScheduledPlanChange } from '../../shared/billing/billing.service.ts';
import { PLAN_LIMITS, isDowngrade } from '../../shared/plans/limits.ts';
import { prisma } from '../../shared/db/prisma.ts';
import { setAuthCookie, clearAuthCookie } from '../../shared/http/cookies.ts';
import { rateLimit, resetRateLimit } from '../../shared/http/middlewares/rate-limit.middleware.ts';
import { requireHuman } from '../../shared/http/middlewares/turnstile.middleware.ts';
import { notifyWelcome } from '../../shared/email/notifications.ts';
import { verifyGoogleCredential } from './google.verifier.ts';
import { env } from '../../config/env.ts';
import { storageService } from '../../shared/storage/storage.service.ts';

// Brute-force / abuse protection for the unauthenticated endpoints.
// Login is limited twice: per IP (one machine hammering many accounts) and per
// e-mail (many machines hammering one account). The per-e-mail counter is
// cleared on a successful login.
const FIFTEEN_MINUTES = 15 * 60;
const emailKey = (request: any) => {
    const email = request.body?.email;
    return typeof email === 'string' ? email.trim().toLowerCase() : null;
};
const loginLimits = [
    rateLimit({ name: 'login:ip', max: 30, windowSeconds: FIFTEEN_MINUTES, key: (r) => r.ip }),
    rateLimit({ name: 'login:email', max: 10, windowSeconds: FIFTEEN_MINUTES, key: emailKey }),
];
const registerLimits = [
    rateLimit({ name: 'register:ip', max: 10, windowSeconds: 60 * 60, key: (r) => r.ip }),
    requireHuman,
];

const planSchema = z.object({
    plan: z.enum(['FREE', 'PROFISSIONAL', 'EMPRESARIAL']),
});

// Body returned by /login and /google: the user plus its billing snapshot.
function sessionBody(user: User) {
    const limits = PLAN_LIMITS[user.plan];
    return {
        user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            plan: user.plan,
            billing: {
                monthlyUsage: user.monthlyUsage,
                monthlyLimit: Number.isFinite(limits.monthlyDocuments) ? limits.monthlyDocuments : null,
                currentPeriodStart: user.currentPeriodStart,
                currentPeriodEnd: user.currentPeriodEnd,
                scheduledPlan: user.scheduledPlan,
                scheduledPlanChangeAt: user.scheduledPlanChangeAt,
            },
        },
    };
}

export async function authRoutes(app: FastifyInstance) {
    const authRepository = new AuthRepository();
    const authService = new AuthService(authRepository);

    // Register
    app.post(
        '/register',
        {
            preHandler: registerLimits,
            schema: {
                description: 'Register a new user',
                tags: ['auth'],
                body: {
                    type: 'object',
                    required: ['email', 'password', 'name'],
                    properties: {
                        email: { type: 'string', format: 'email' },
                        password: { type: 'string', minLength: 6 },
                        name: { type: 'string' },
                        // Cloudflare Turnstile token; required when Turnstile is configured.
                        captchaToken: { type: 'string', maxLength: 2048 },
                    },
                },
            },
        },
        async (request, reply) => {
            const data = request.body as any;
            const user = await authService.register(data);
            const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
            setAuthCookie(reply, token);
            await notifyWelcome(user);
            return reply.status(201).send({
                user: { id: user.id, email: user.email, name: user.name, role: user.role, plan: user.plan },
            });
        }
    );

    // Login
    app.post(
        '/login',
        {
            preHandler: loginLimits,
            schema: {
                description: 'Login with email and password',
                tags: ['auth'],
                body: {
                    type: 'object',
                    required: ['email', 'password'],
                    properties: {
                        email: { type: 'string', format: 'email' },
                        password: { type: 'string' },
                    },
                },
            },
        },
        async (request, reply) => {
            const data = request.body as any;
            const user = await authService.login(data);
            await resetRateLimit('login:email', String(data.email).trim().toLowerCase());
            const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
            setAuthCookie(reply, token);
            return sessionBody(user);
        }
    );

    // Public config the login screen needs before the user is authenticated.
    app.get('/config', async () => ({
        googleClientId: env.GOOGLE_CLIENT_ID || null,
        turnstileSiteKey: env.TURNSTILE_SECRET_KEY ? env.TURNSTILE_SITE_KEY || null : null,
    }));

    // Sign in / sign up with Google. The browser gets an ID token from Google
    // Identity Services and posts it here; we verify it and open a session.
    app.post(
        '/google',
        {
            preHandler: loginLimits[0], // per-IP limit, shared with password login
            schema: {
                description: 'Login or register with a Google ID token',
                tags: ['auth'],
                body: {
                    type: 'object',
                    required: ['credential'],
                    properties: { credential: { type: 'string', minLength: 1, maxLength: 4096 } },
                },
            },
        },
        async (request, reply) => {
            const { credential } = request.body as { credential: string };
            const identity = await verifyGoogleCredential(credential);
            const { user, created } = await authService.loginWithGoogle(identity);
            const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role });
            setAuthCookie(reply, token);
            if (created) await notifyWelcome(user);
            return reply.status(created ? 201 : 200).send(sessionBody(user));
        }
    );

    // Logout — clears the httpOnly auth cookie.
    app.post('/logout', async (_request, reply) => {
        clearAuthCookie(reply);
        return reply.status(204).send();
    });

    // Get Me
    app.get(
        '/me',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Get current user profile and plan status',
                tags: ['auth'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const user = await authService.getUserById((request as any).user.id);
            const profile = user.companyProfile;
            const limits = PLAN_LIMITS[user.plan];
            return {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                plan: user.plan,
                stripeCustomerId: user.stripeCustomerId,
                subscription: user.subscription ? {
                    status: user.subscription.status,
                    currentPeriodEnd: user.subscription.currentPeriodEnd,
                    cancelAtPeriodEnd: user.subscription.cancelAtPeriodEnd,
                    billingCycle: user.subscription.billingCycle,
                } : null,
                billing: {
                    monthlyUsage: user.monthlyUsage,
                    monthlyLimit: Number.isFinite(limits.monthlyDocuments) ? limits.monthlyDocuments : null,
                    currentPeriodStart: user.currentPeriodStart,
                    currentPeriodEnd: user.currentPeriodEnd,
                    scheduledPlan: user.scheduledPlan,
                    scheduledPlanChangeAt: user.scheduledPlanChangeAt,
                },
                companyProfile: profile ? {
                    companyName: profile.name,
                    document: profile.document,
                    phone: profile.phone,
                    address: profile.address,
                    brandColor: profile.brandColor,
                    logoUrl: profile.logoStorage ? storageService.toUrl(profile.logoStorage) : null,
                } : null,
            };
        }
    );

    // Change plan (dev/no-Stripe). Upgrades apply immediately; downgrades are scheduled.
    app.patch(
        '/plan',
        { preHandler: [app.authenticate] },
        async (request, reply) => {
            const { plan } = planSchema.parse(request.body);
            const userId = (request as any).user.id;
            const current = await prisma.user.findUnique({ where: { id: userId } });
            if (!current) return reply.status(404).send({ error: 'NotFound', message: 'User not found' });

            // A paid Stripe subscription changes plan through
            // POST /payments/change-plan, which also changes what Stripe charges.
            if (current.stripeSubscriptionId && current.plan !== 'FREE') {
                return reply.status(409).send({
                    error: 'Conflict',
                    message: 'Sua assinatura é gerenciada pelo pagamento. Use a troca de plano.',
                });
            }

            const wasDowngrade = isDowngrade(current.plan, plan);

            // Upgrade é pago: com Stripe configurado (ou em produção) só entra pelo
            // checkout/webhook. Sem isso, qualquer usuário virava Empresarial de graça.
            const freeUpgradeAllowed = env.NODE_ENV !== 'production' && !env.STRIPE_SECRET_KEY;
            if (plan !== current.plan && !wasDowngrade && !freeUpgradeAllowed) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'Para mudar para um plano maior, use o pagamento.',
                });
            }

            const updated = await changePlan(current, plan);
            return reply.send({
                plan: updated.plan,
                scheduledPlan: updated.scheduledPlan,
                scheduledPlanChangeAt: updated.scheduledPlanChangeAt,
                kind: plan === current.plan ? 'noop' : wasDowngrade ? 'scheduled-downgrade' : 'immediate-upgrade',
            });
        }
    );

    // Cancel a pending downgrade
    app.delete(
        '/plan/scheduled',
        { preHandler: [app.authenticate] },
        async (request, reply) => {
            const userId = (request as any).user.id;
            const current = await prisma.user.findUnique({ where: { id: userId } });
            if (!current) return reply.status(404).send({ error: 'NotFound', message: 'User not found' });
            if (current.stripeSubscriptionId && current.plan !== 'FREE') {
                return reply.status(409).send({
                    error: 'Conflict',
                    message: 'Sua assinatura é gerenciada pelo pagamento. Use DELETE /payments/scheduled-change.',
                });
            }
            const updated = await cancelScheduledPlanChange(current);
            return reply.send({
                plan: updated.plan,
                scheduledPlan: updated.scheduledPlan,
                scheduledPlanChangeAt: updated.scheduledPlanChangeAt,
            });
        }
    );
}

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { User } from '@prisma/client';
import { AuthRepository } from './auth.repository.ts';
import { AuthService } from './auth.service.ts';
import { changePlan, cancelScheduledPlanChange } from '../../shared/billing/billing.service.ts';
import { PLAN_LIMITS, isDowngrade } from '../../shared/plans/limits.ts';
import { prisma } from '../../shared/db/prisma.ts';
import { clearAuthCookie } from '../../shared/http/cookies.ts';
import { rateLimit, resetRateLimit } from '../../shared/http/middlewares/rate-limit.middleware.ts';
import { requireHuman } from '../../shared/http/middlewares/turnstile.middleware.ts';
import { notifyWelcome } from '../../shared/email/notifications.ts';
import { AccountService } from './account.service.ts';
import { StripeProvider } from '../payments/providers/stripe.provider.ts';
import { startSession } from './session.ts';
import {
    PASSWORD_MAX,
    PASSWORD_MIN,
    changePasswordSchema,
    deleteAccountSchema,
    forgotPasswordSchema,
    loginSchema,
    parseBody,
    registerSchema,
    resetPasswordSchema,
    tokenSchema,
} from './auth.schema.ts';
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
// "Forgot password" sends e-mail: limited per address too, so it can't be used
// to flood someone's inbox.
const forgotLimits = [
    rateLimit({ name: 'forgot:ip', max: 10, windowSeconds: 60 * 60, key: (r) => r.ip }),
    rateLimit({ name: 'forgot:email', max: 3, windowSeconds: 60 * 60, key: emailKey }),
];
const linkLimits = [rateLimit({ name: 'link:ip', max: 30, windowSeconds: FIFTEEN_MINUTES, key: (r) => r.ip })];
// Logged-in actions that check the current password: per account, against
// someone guessing it from an open session.
const userKey = (request: any) => request.user?.id ?? null;
const passwordCheckLimits = [
    rateLimit({ name: 'password-check:user', max: 10, windowSeconds: FIFTEEN_MINUTES, key: userKey }),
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
            emailVerified: user.emailVerifiedAt !== null,
            hasPassword: user.passwordHash !== null,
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
    const accountService = new AccountService(new StripeProvider());

    // Register
    app.post(
        '/register',
        {
            preHandler: registerLimits,
            schema: {
                description: 'Register a new user',
                tags: ['auth'],
                // Shape only; the rules (and their messages) are in registerSchema.
                body: {
                    type: 'object',
                    required: ['email', 'password', 'name'],
                    properties: {
                        email: { type: 'string', maxLength: 254 },
                        password: { type: 'string', minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX },
                        name: { type: 'string', maxLength: 200 },
                        acceptTerms: { type: 'boolean' },
                        // Cloudflare Turnstile token; required when Turnstile is configured.
                        captchaToken: { type: 'string', maxLength: 2048 },
                    },
                },
            },
        },
        async (request, reply) => {
            const data = parseBody(registerSchema, request.body);
            const user = await authService.register(data);
            startSession(app, reply, user);
            await accountService.sendWelcome(user);
            return reply.status(201).send(sessionBody(user));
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
                        email: { type: 'string', maxLength: 254 },
                        password: { type: 'string', maxLength: PASSWORD_MAX },
                    },
                },
            },
        },
        async (request, reply) => {
            const data = parseBody(loginSchema, request.body);
            const user = await authService.login(data);
            await resetRateLimit('login:email', data.email);
            startSession(app, reply, user);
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
            startSession(app, reply, user);
            if (created) await notifyWelcome(user);
            return reply.status(created ? 201 : 200).send(sessionBody(user));
        }
    );

    // Logout — clears the httpOnly auth cookie.
    app.post('/logout', async (_request, reply) => {
        clearAuthCookie(reply);
        return reply.status(204).send();
    });

    // Ends every session of the account, this one included.
    app.post(
        '/logout-all',
        { preHandler: [app.authenticate], schema: { description: 'Sign out on every device', tags: ['auth'] } },
        async (request, reply) => {
            await accountService.endAllSessions((request as any).user.id);
            clearAuthCookie(reply);
            return reply.status(204).send();
        }
    );

    // Confirms the e-mail address with the link sent at sign-up. Works without
    // a session: the link is often opened on another device.
    app.post(
        '/verify-email',
        { preHandler: linkLimits, schema: { description: 'Confirm the e-mail address', tags: ['auth'] } },
        async (request, reply) => {
            const { token } = parseBody(tokenSchema, request.body);
            await accountService.verifyEmail(token);
            return reply.send({ ok: true });
        }
    );

    // Sends a password reset link. Same answer whether the e-mail exists or not.
    app.post(
        '/forgot-password',
        { preHandler: forgotLimits, schema: { description: 'Send a password reset link', tags: ['auth'] } },
        async (request, reply) => {
            const { email } = parseBody(forgotPasswordSchema, request.body);
            await accountService.requestPasswordReset(email);
            return reply.send({ ok: true });
        }
    );

    // Sets a new password with the reset link. Ends every open session; the
    // person signs in again with the new password.
    app.post(
        '/reset-password',
        { preHandler: linkLimits, schema: { description: 'Set a new password with a reset link', tags: ['auth'] } },
        async (request, reply) => {
            const { token, password } = parseBody(resetPasswordSchema, request.body);
            await accountService.resetPassword(token, password);
            clearAuthCookie(reply);
            return reply.send({ ok: true });
        }
    );

    // Logged-in password change. Other sessions end; this one gets a new cookie.
    app.post(
        '/change-password',
        {
            preHandler: [app.authenticate, ...passwordCheckLimits],
            schema: { description: 'Change the password (asks for the current one)', tags: ['auth'] },
        },
        async (request, reply) => {
            const { currentPassword, newPassword } = parseBody(changePasswordSchema, request.body);
            const user = await accountService.changePassword((request as any).user.id, currentPassword, newPassword);
            startSession(app, reply, user);
            return reply.send({ ok: true });
        }
    );

    // Deletes the account and all its data; cancels the subscription at once.
    app.delete(
        '/account',
        {
            preHandler: [app.authenticate, ...passwordCheckLimits],
            schema: { description: 'Delete the account and all its data', tags: ['auth'] },
        },
        async (request, reply) => {
            const confirm = parseBody(deleteAccountSchema, request.body);
            await accountService.deleteAccount((request as any).user.id, confirm);
            clearAuthCookie(reply);
            return reply.status(204).send();
        }
    );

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
                emailVerified: user.emailVerifiedAt !== null,
                hasPassword: user.passwordHash !== null,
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

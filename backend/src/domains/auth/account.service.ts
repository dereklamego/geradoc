import argon2 from 'argon2';
import type { User } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.ts';
import { consumeToken, issueToken } from './auth-tokens.ts';
import {
    notifyAccountDeleted,
    notifyPasswordChanged,
    notifyPasswordReset,
    notifyWelcome,
} from '../../shared/email/notifications.ts';

// Account lifecycle beyond login: e-mail confirmation, password recovery and
// change, ending sessions, and deleting the account.

function httpError(statusCode: number, code: string, message: string): Error {
    const error = new Error(message);
    (error as any).statusCode = statusCode;
    (error as any).code = code;
    return error;
}

const invalidLink = () =>
    httpError(400, 'INVALID_TOKEN', 'Este link é inválido, já foi usado ou expirou.');

// Only what's needed to cancel billing when an account is deleted.
export interface BillingCanceller {
    isConfigured(): boolean;
    deleteCustomer(customerId: string): Promise<void>;
}

export class AccountService {
    constructor(private billing: BillingCanceller) { }

    // Welcome e-mail of a password sign-up, carrying the confirmation link.
    async sendWelcome(user: Pick<User, 'id' | 'name' | 'email'>): Promise<void> {
        const token = await issueToken(user.id, 'EMAIL_VERIFICATION');
        await notifyWelcome(user, token);
    }

    async verifyEmail(rawToken: string): Promise<void> {
        const userId = await consumeToken(rawToken, 'EMAIL_VERIFICATION');
        if (!userId) throw invalidLink();
        await prisma.user.updateMany({
            where: { id: userId, emailVerifiedAt: null },
            data: { emailVerifiedAt: new Date() },
        });
    }

    // Always resolves the same way, whether or not the e-mail has an account,
    // so the form doesn't reveal who is a customer.
    async requestPasswordReset(email: string): Promise<void> {
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return;
        const token = await issueToken(user.id, 'PASSWORD_RESET');
        await notifyPasswordReset(user, token);
    }

    // Sets the new password and ends every open session. The person proved they
    // read this inbox, so the e-mail counts as confirmed too.
    async resetPassword(rawToken: string, newPassword: string): Promise<void> {
        const passwordHash = await argon2.hash(newPassword);
        const user = await prisma.$transaction(async (tx) => {
            const userId = await consumeToken(rawToken, 'PASSWORD_RESET', tx);
            if (!userId) throw invalidLink();
            const current = await tx.user.findUniqueOrThrow({ where: { id: userId } });
            return tx.user.update({
                where: { id: userId },
                data: {
                    passwordHash,
                    sessionVersion: { increment: 1 },
                    emailVerifiedAt: current.emailVerifiedAt ?? new Date(),
                },
            });
        });
        await notifyPasswordChanged(user);
    }

    // Logged-in change. Returns the updated user so the caller can reissue the
    // current session (every other one is ended by the version bump).
    async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<User> {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
        if (!user.passwordHash) {
            throw httpError(400, 'NO_PASSWORD', 'Sua conta não tem senha. Use "Esqueceu a senha?" no login para criar uma.');
        }
        // 400, not 401: a 401 makes the frontend treat the session as expired.
        if (!(await argon2.verify(user.passwordHash, currentPassword))) {
            throw httpError(400, 'INVALID_PASSWORD', 'A senha atual está incorreta.');
        }
        const updated = await prisma.user.update({
            where: { id: userId },
            data: { passwordHash: await argon2.hash(newPassword), sessionVersion: { increment: 1 } },
        });
        await notifyPasswordChanged(updated);
        return updated;
    }

    async endAllSessions(userId: string): Promise<void> {
        await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
    }

    // Deletes the account and everything that belongs to it. Billing goes
    // first: if Stripe can't be reached, nothing is deleted, so no one is left
    // with a subscription still charging and no account to cancel it from.
    async deleteAccount(userId: string, confirm: { password?: string; confirmation?: string }): Promise<void> {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

        if (user.passwordHash) {
            if (!confirm.password || !(await argon2.verify(user.passwordHash, confirm.password))) {
                throw httpError(400, 'INVALID_PASSWORD', 'Senha incorreta.');
            }
        } else if (confirm.confirmation?.trim().toUpperCase() !== 'EXCLUIR') {
            throw httpError(400, 'CONFIRMATION_REQUIRED', 'Digite EXCLUIR para confirmar.');
        }

        if (user.stripeCustomerId && this.billing.isConfigured()) {
            try {
                // Deleting the Stripe customer cancels its subscriptions at once.
                await this.billing.deleteCustomer(user.stripeCustomerId);
            } catch (err: any) {
                if (err?.code !== 'resource_missing') {
                    console.error(`[account] Stripe falhou ao excluir o cliente (user ${user.id}):`, err);
                    throw httpError(502, 'BILLING_UNAVAILABLE', 'Não foi possível cancelar a assinatura agora. Tente novamente em alguns minutos.');
                }
            }
        }

        const where = { userId };
        await prisma.$transaction([
            prisma.document.deleteMany({ where }),
            prisma.documentDraft.deleteMany({ where }),
            prisma.folder.deleteMany({ where }),
            prisma.client.deleteMany({ where }),
            prisma.service.deleteMany({ where }),
            prisma.companyProfile.deleteMany({ where }),
            prisma.subscription.deleteMany({ where }),
            prisma.planEvent.deleteMany({ where }),
            prisma.authToken.deleteMany({ where }),
            prisma.user.delete({ where: { id: userId } }),
        ]);

        await notifyAccountDeleted(user);
    }
}

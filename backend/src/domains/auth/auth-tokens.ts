import { createHash, randomBytes } from 'node:crypto';
import type { AuthTokenType, Prisma } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.ts';

// Single-use links sent by e-mail. The raw token (256 random bits) only exists
// in the e-mail; the database keeps its SHA-256.

const HOUR = 60 * 60 * 1000;

export const TOKEN_TTL: Record<AuthTokenType, number> = {
    // There is no "resend" button: the link has to outlive a busy week. Resetting
    // the password by e-mail also confirms the address.
    EMAIL_VERIFICATION: 7 * 24 * HOUR,
    PASSWORD_RESET: 1 * HOUR,
};

export function hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
}

type Db = Prisma.TransactionClient | typeof prisma;

// Issues a new link for the user, voiding any unused one of the same type, so
// only the latest e-mail works.
export async function issueToken(userId: string, type: AuthTokenType, db: Db = prisma): Promise<string> {
    const raw = randomBytes(32).toString('base64url');
    const now = new Date();
    await db.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: now } });
    await db.authToken.create({
        data: { userId, type, tokenHash: hashToken(raw), expiresAt: new Date(now.getTime() + TOKEN_TTL[type]) },
    });
    return raw;
}

// Spends a link: returns its user id, or null when the token is unknown,
// expired, of another type or already used. The update is conditional, so two
// simultaneous requests with the same link can't both succeed.
export async function consumeToken(raw: string, type: AuthTokenType, db: Db = prisma): Promise<string | null> {
    const tokenHash = hashToken(raw);
    const now = new Date();
    const { count } = await db.authToken.updateMany({
        where: { tokenHash, type, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
    });
    if (count === 0) return null;
    const token = await db.authToken.findUnique({ where: { tokenHash }, select: { userId: true } });
    return token?.userId ?? null;
}

import { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../../db/prisma.ts';

interface RateLimitOptions {
    // Namespace of the counter, e.g. "login:ip".
    name: string;
    // Max requests allowed per window.
    max: number;
    windowSeconds: number;
    // What to count by (IP, e-mail...). Returning null/empty skips the check.
    key: (request: FastifyRequest) => string | null | undefined;
}

// Counts one hit for `key` in the current fixed window and returns the row.
// Stored in Postgres (not in memory) because the API runs on Lambda, where
// each instance would otherwise keep its own counter.
async function hit(key: string, windowSeconds: number) {
    const now = new Date();
    // Drop this key's expired window first, so the upsert below starts a new one.
    await prisma.rateLimit.deleteMany({ where: { key, expiresAt: { lte: now } } });
    return prisma.rateLimit.upsert({
        where: { key },
        create: { key, count: 1, expiresAt: new Date(now.getTime() + windowSeconds * 1000) },
        update: { count: { increment: 1 } },
    });
}

// Fastify preHandler factory. Fails OPEN: if the counter store is unavailable
// the request goes through — a rate-limit outage must not become a login outage.
export function rateLimit(options: RateLimitOptions) {
    return async function rateLimitHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
        const rawKey = options.key(request);
        if (!rawKey) return;
        const key = `${options.name}:${rawKey}`;

        let row: { count: number; expiresAt: Date };
        try {
            row = await hit(key, options.windowSeconds);
        } catch (err) {
            request.log.error({ err, key }, '[rate-limit] store unavailable, allowing request');
            return;
        }

        if (row.count > options.max) {
            const retryAfter = Math.max(1, Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000));
            const minutes = Math.ceil(retryAfter / 60);
            request.log.warn({ key, count: row.count }, '[rate-limit] blocked');
            return reply
                .status(429)
                .header('Retry-After', String(retryAfter))
                .send({
                    error: 'Too Many Requests',
                    message: `Muitas tentativas. Tente novamente em ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`,
                    code: 'RATE_LIMITED',
                });
        }

        // Opportunistic cleanup of other keys' expired windows (~1% of requests).
        if (Math.random() < 0.01) {
            prisma.rateLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } }).catch(() => undefined);
        }
    };
}

// Clears a counter, e.g. the per-e-mail login counter after a successful login.
export async function resetRateLimit(name: string, rawKey: string): Promise<void> {
    try {
        await prisma.rateLimit.deleteMany({ where: { key: `${name}:${rawKey}` } });
    } catch {
        // best-effort
    }
}

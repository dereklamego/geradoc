import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../../config/env.ts';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type TurnstileResult = 'ok' | 'invalid' | 'unavailable';

// Checks a Cloudflare Turnstile token with Cloudflare. Each token is valid for
// one check only, within 5 minutes of being issued.
export async function verifyTurnstile(token: string | undefined, ip?: string): Promise<TurnstileResult> {
    if (!env.TURNSTILE_SECRET_KEY) return 'ok';
    if (!token) return 'invalid';

    const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
    if (ip) form.set('remoteip', ip);

    try {
        const res = await fetch(SITEVERIFY_URL, {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return 'unavailable';
        const body = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
        if (body.success) return 'ok';
        // A wrong or missing secret is our misconfiguration, not a bot.
        const codes = body['error-codes'] ?? [];
        if (codes.some((c) => c.includes('secret'))) {
            console.error(`[turnstile] Cloudflare recusou a chave secreta: ${codes.join(', ')}`);
            return 'unavailable';
        }
        return 'invalid';
    } catch (err) {
        console.error('[turnstile] Falha ao consultar a Cloudflare:', err);
        return 'unavailable';
    }
}

// Fastify preHandler for the sign-up route: rejects requests without a valid
// Turnstile token (body.captchaToken). Skipped when Turnstile isn't configured.
// Fails CLOSED when Cloudflare can't be reached, since letting requests through
// would switch the protection off exactly when someone floods the endpoint.
export async function requireHuman(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const token = (request.body as { captchaToken?: unknown } | undefined)?.captchaToken;
    const result = await verifyTurnstile(typeof token === 'string' ? token : undefined, request.ip);
    if (result === 'ok') return;
    if (result === 'unavailable') {
        return reply.status(503).send({
            error: 'Service Unavailable',
            message: 'Não foi possível concluir a verificação anti-robô. Tente novamente em instantes.',
            code: 'CAPTCHA_UNAVAILABLE',
        });
    }
    return reply.status(400).send({
        error: 'Bad Request',
        message: 'Confirme a verificação anti-robô e tente de novo.',
        code: 'CAPTCHA_FAILED',
    });
}

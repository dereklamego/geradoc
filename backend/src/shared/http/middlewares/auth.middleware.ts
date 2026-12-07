import { jwtVerify } from 'jose';
import { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../../config/env.ts';
import { prisma } from '../../db/prisma.ts';
import { syncBilling } from '../../billing/billing.service.ts';
import { AUTH_COOKIE } from '../cookies.ts';

const JWT_SECRET = new TextEncoder().encode(env.JWT_SECRET);

export interface UserPayload {
    id: string;
    email: string;
    role: string;
    sv?: number;
}

// Reads the JWT from the httpOnly cookie. Falls back to the Authorization
// header for non-browser clients (e.g. API tooling, tests).
function extractToken(request: FastifyRequest): string | null {
    const cookieToken = request.cookies?.[AUTH_COOKIE];
    if (cookieToken) return cookieToken;

    const header = request.headers?.authorization;
    if (!header) return null;
    const [bearer, token] = header.split(' ');
    if (bearer !== 'Bearer' || !token) return null;
    return token;
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const token = extractToken(request);
    if (!token) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'Missing token', code: 'UNAUTHORIZED' });
    }

    let payload: any;
    try {
        ({ payload } = await jwtVerify(token, JWT_SECRET));
    } catch (err: any) {
        request.log.warn({ url: request.url, errMsg: err?.message }, '[auth] jwtVerify failed');
        return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid or expired token', code: 'UNAUTHORIZED' });
    }

    // The account must still exist, and the session must not have been ended
    // (password change/reset, "sign out everywhere"): those bump
    // sessionVersion, and tokens carry the version they were issued with.
    // Tokens from before "sv" existed count as version 0.
    const dbUser = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!dbUser || (payload.sv ?? 0) !== dbUser.sessionVersion) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'Session ended', code: 'UNAUTHORIZED' });
    }

    (request as any).user = payload as UserPayload;

    // Lazy billing sync — billing failures must NOT log the user out
    try {
        await syncBilling(dbUser);
    } catch (err) {
        request.log.error({ err }, 'syncBilling failed (non-fatal)');
    }
}

// For routes that need a confirmed e-mail address (subscribing to a plan).
// Runs after `authenticate`.
export async function requireVerifiedEmail(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const userId = (request as any).user?.id;
    const user = userId
        ? await prisma.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } })
        : null;
    if (!user?.emailVerifiedAt) {
        return reply.status(403).send({
            error: 'Forbidden',
            message: 'Confirme seu e-mail para assinar um plano. Enviamos o link de confirmação quando você criou a conta.',
            code: 'EMAIL_NOT_VERIFIED',
        });
    }
}

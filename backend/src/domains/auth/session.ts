import type { FastifyInstance, FastifyReply } from 'fastify';
import { setAuthCookie } from '../../shared/http/cookies.ts';

interface SessionUser {
    id: string;
    email: string;
    role: string;
    sessionVersion: number;
}

// Opens a session: signs the JWT and sets it as the httpOnly cookie. "sv" is
// checked against User.sessionVersion on every request (auth.middleware), so
// bumping the version ends every session opened before it.
export function startSession(app: FastifyInstance, reply: FastifyReply, user: SessionUser): void {
    const token = app.jwt.sign({ id: user.id, email: user.email, role: user.role, sv: user.sessionVersion });
    setAuthCookie(reply, token);
}

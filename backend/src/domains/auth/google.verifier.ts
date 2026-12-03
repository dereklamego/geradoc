import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../../config/env.ts';

// Google's public signing keys (cached and rotated by jose).
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export interface GoogleIdentity {
    googleId: string;
    email: string;
    name: string;
}

function unauthorized(message: string): Error {
    const error = new Error(message);
    (error as any).statusCode = 401;
    return error;
}

// Verifies a Google ID token (the `credential` returned by Google Identity
// Services in the browser): signature, issuer, expiry and — crucially — that
// it was issued for OUR client id, not for some other site's.
export async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity> {
    if (!env.GOOGLE_CLIENT_ID) {
        const error = new Error('Login com Google não está configurado.');
        (error as any).statusCode = 503;
        throw error;
    }

    let payload: Record<string, unknown>;
    try {
        ({ payload } = await jwtVerify(credential, GOOGLE_JWKS, {
            issuer: ['https://accounts.google.com', 'accounts.google.com'],
            audience: env.GOOGLE_CLIENT_ID,
        }));
    } catch {
        throw unauthorized('Não foi possível validar o login com Google. Tente novamente.');
    }

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!payload.sub || !email || payload.email_verified !== true) {
        throw unauthorized('Sua conta Google não tem um e-mail verificado.');
    }

    const name = typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : email.split('@')[0];

    return { googleId: String(payload.sub), email, name };
}

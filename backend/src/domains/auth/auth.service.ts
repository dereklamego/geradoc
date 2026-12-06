import argon2 from 'argon2';
import { AuthRepository } from './auth.repository.ts';
import { RegisterInput, LoginInput } from './auth.schema.ts';
import { TERMS_VERSION } from '../../shared/legal.ts';

export class AuthService {
    constructor(private authRepository: AuthRepository) { }

    // `data` comes through registerSchema: e-mail already trimmed and lower case.
    async register(data: RegisterInput) {
        const { email, password, name } = data;

        const existingUser = await this.authRepository.findByEmail(email);
        if (existingUser) {
            const error = new Error('Já existe uma conta com este e-mail. Entre ou use "Esqueceu a senha?".');
            (error as any).statusCode = 409;
            (error as any).code = 'EMAIL_TAKEN';
            throw error;
        }

        const passwordHash = await argon2.hash(password);

        return this.authRepository.create({
            email,
            passwordHash,
            name,
            termsAcceptedAt: new Date(),
            termsVersion: TERMS_VERSION,
        });
    }

    async login(data: LoginInput) {
        const { email, password } = data;

        const user = await this.authRepository.findByEmail(email);
        if (!user) {
            const error = new Error('Invalid credentials');
            (error as any).statusCode = 401;
            throw error;
        }

        // Accounts created through Google have no password: password login
        // fails exactly like a wrong password (no hint about the account).
        const isPasswordValid = user.passwordHash
            ? await argon2.verify(user.passwordHash, password)
            : false;
        if (!isPasswordValid) {
            const error = new Error('Invalid credentials');
            (error as any).statusCode = 401;
            throw error;
        }

        return user;
    }

    // Sign in (or sign up) with an already-verified Google identity.
    // `created` tells the caller whether this was a brand-new account.
    async loginWithGoogle(identity: { googleId: string; email: string; name: string }) {
        const byGoogleId = await this.authRepository.findByGoogleId(identity.googleId);
        if (byGoogleId) return { user: byGoogleId, created: false };

        // Same e-mail already registered with a password: link the Google
        // account to it. Safe because Google has verified that e-mail.
        const byEmail = await this.authRepository.findByEmail(identity.email.trim().toLowerCase());
        if (byEmail) {
            const user = await this.authRepository.linkGoogle(byEmail.id, identity.googleId);
            return { user, created: false };
        }

        // Google has verified the address, so the account is born confirmed.
        const user = await this.authRepository.create({
            email: identity.email.trim().toLowerCase(),
            name: identity.name,
            passwordHash: null,
            googleId: identity.googleId,
            emailVerifiedAt: new Date(),
        });
        return { user, created: true };
    }

    async getUserById(id: string) {
        const user = await this.authRepository.findById(id);
        if (!user) {
            const error = new Error('User not found');
            (error as any).statusCode = 404;
            throw error;
        }
        return user;
    }
}

import { z } from 'zod';
import * as dotenv from 'dotenv';
dotenv.config();

const envSchema = z.object({
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(1),
    PORT: z.string().default('3000'),
    STRIPE_PUBLIC_KEY: z.string().optional(),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_API_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    // Recurring price IDs (price_...). Optional in development, where the
    // test-mode prices in payments.service.ts are used; required with live keys.
    STRIPE_PRICE_PRO_MONTHLY: z.string().optional(),
    STRIPE_PRICE_PRO_QUARTERLY: z.string().optional(),
    STRIPE_PRICE_PRO_YEARLY: z.string().optional(),
    STRIPE_PRICE_BUSINESS_MONTHLY: z.string().optional(),
    STRIPE_PRICE_BUSINESS_QUARTERLY: z.string().optional(),
    STRIPE_PRICE_BUSINESS_YEARLY: z.string().optional(),
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // Auth cookie tuning. For front/back on different subdomains
    // (app.example.com / api.example.com) use SameSite=none + Secure and set
    // COOKIE_DOMAIN=.example.com so the cookie is shared across subdomains.
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_DOMAIN: z.string().optional(),
    // Name of the auth cookie. Each environment that shares a root domain
    // (dev.example.com / app.example.com) needs its own name, otherwise the
    // browser sends one environment's session to the other's API.
    AUTH_COOKIE_NAME: z.string().min(1).default('mestredocs_token'),
    // Deployment stage ("dev", "prod"); empty when running locally.
    // Outside "prod", e-mail subjects get a [DEV]-style prefix.
    APP_STAGE: z.string().optional(),
    // Transactional e-mail (Resend). Both optional: when missing, e-mails are
    // skipped with a warning instead of failing the request.
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(), // e.g. 'MestreDocs <cobranca@seudominio.com.br>'
    // Google sign-in: OAuth 2.0 "Web application" client id. Optional — when
    // missing, the Google button is hidden and /auth/google answers 503.
    GOOGLE_CLIENT_ID: z.string().optional(),
    // Cloudflare Turnstile (anti-bot check on sign-up). Optional — when the
    // secret is missing the check is skipped (local and tests). The site key is
    // public: the frontend gets it from GET /auth/config.
    TURNSTILE_SITE_KEY: z.string().optional(),
    TURNSTILE_SECRET_KEY: z.string().optional(),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    console.error('❌ Invalid environment variables:', result.error.format());
    process.exit(1);
}

// Live Stripe keys with the test-mode price IDs would create checkouts for
// prices that don't exist in live mode. Fail at boot instead.
const stripeKey = result.data.STRIPE_SECRET_KEY ?? result.data.STRIPE_API_KEY;
if (stripeKey?.startsWith('sk_live_')) {
    const priceVars = [
        'STRIPE_PRICE_PRO_MONTHLY',
        'STRIPE_PRICE_PRO_QUARTERLY',
        'STRIPE_PRICE_PRO_YEARLY',
        'STRIPE_PRICE_BUSINESS_MONTHLY',
        'STRIPE_PRICE_BUSINESS_QUARTERLY',
        'STRIPE_PRICE_BUSINESS_YEARLY',
    ] as const;
    const missing = priceVars.filter((name) => !result.data[name]);
    if (missing.length > 0) {
        console.error(`❌ Live Stripe key set but these price IDs are missing: ${missing.join(', ')}`);
        process.exit(1);
    }
}

export const env = {
    ...result.data,
    // Allow STRIPE_API_KEY as alias (legacy naming)
    STRIPE_SECRET_KEY: result.data.STRIPE_SECRET_KEY ?? result.data.STRIPE_API_KEY,
};

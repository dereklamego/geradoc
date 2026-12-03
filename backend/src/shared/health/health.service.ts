import { prisma } from '../db/prisma.ts';
import { StripeProvider } from '../../domains/payments/providers/stripe.provider.ts';

type CheckStatus = 'ok' | 'error' | 'not_configured';

interface CheckResult {
    status: CheckStatus;
    latencyMs?: number;
    error?: string;
}

export interface HealthReport {
    status: 'ok' | 'degraded' | 'down';
    timestamp: string;
    checks: { database: CheckResult; stripe: CheckResult };
}

const CHECK_TIMEOUT_MS = 3000;
// Stripe is probed at most once a minute: uptime monitors hit /health every few
// seconds and each probe is a real (rate-limited) Stripe API call.
const STRIPE_CACHE_MS = 60_000;

const stripeProvider = new StripeProvider();
let stripeCache: { at: number; result: CheckResult } | null = null;

async function timed(fn: () => Promise<unknown>): Promise<CheckResult> {
    const started = Date.now();
    let timer: NodeJS.Timeout | undefined;
    try {
        await Promise.race([
            fn(),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(`timeout after ${CHECK_TIMEOUT_MS}ms`)), CHECK_TIMEOUT_MS);
            }),
        ]);
        return { status: 'ok', latencyMs: Date.now() - started };
    } catch (err: any) {
        // Only the error class/message head — never connection strings or keys.
        const message = String(err?.message ?? err)
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .pop()
            ?.slice(0, 120) ?? 'unknown error';
        return { status: 'error', latencyMs: Date.now() - started, error: message };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function checkStripe(): Promise<CheckResult> {
    if (!stripeProvider.isConfigured()) return { status: 'not_configured' };
    if (stripeCache && Date.now() - stripeCache.at < STRIPE_CACHE_MS) return stripeCache.result;

    const result = await timed(() => stripeProvider.ping());
    stripeCache = { at: Date.now(), result };
    return result;
}

export async function checkHealth(): Promise<HealthReport> {
    const [database, stripe] = await Promise.all([
        timed(() => prisma.$queryRaw`SELECT 1`),
        checkStripe(),
    ]);

    let status: HealthReport['status'] = 'ok';
    if (database.status === 'error') status = 'down';
    else if (stripe.status === 'error') status = 'degraded';

    return { status, timestamp: new Date().toISOString(), checks: { database, stripe } };
}

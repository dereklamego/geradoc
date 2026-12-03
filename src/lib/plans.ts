export type PlanId = 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL';

export interface PlanInfo {
    id: PlanId;
    label: string;
    monthlyDocuments: number | null; // null = unlimited
    customLogo: boolean;
    watermark: boolean;
    premiumTemplates: boolean;
    reports: boolean; // página de Relatórios e gráficos do Início
    rank: number;
}

export const PLANS: Record<PlanId, PlanInfo> = {
    FREE: {
        id: 'FREE',
        label: 'Gratuito',
        monthlyDocuments: 2,
        customLogo: false,
        watermark: true,
        premiumTemplates: false,
        reports: false,
        rank: 0,
    },
    PROFISSIONAL: {
        id: 'PROFISSIONAL',
        label: 'Profissional',
        monthlyDocuments: 30,
        customLogo: true,
        watermark: false,
        premiumTemplates: true,
        reports: false,
        rank: 1,
    },
    EMPRESARIAL: {
        id: 'EMPRESARIAL',
        label: 'Empresarial',
        monthlyDocuments: null,
        customLogo: true,
        watermark: false,
        premiumTemplates: true,
        reports: true,
        rank: 2,
    },
};

export function toPlanId(plan: string | undefined | null): PlanId {
    if (!plan) return 'FREE';
    const upper = plan.toUpperCase();
    if (upper === 'PROFISSIONAL' || upper === 'EMPRESARIAL' || upper === 'FREE') return upper;
    return 'FREE';
}

export function isDowngrade(current: PlanId, target: PlanId): boolean {
    return PLANS[target].rank < PLANS[current].rank;
}

export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';

const CYCLE_MONTHS: Record<BillingCycle, number> = { monthly: 1, quarterly: 3, yearly: 12 };

/**
 * What choosing `target` means for someone on `current`. The cycle only
 * counts when the current one is known (a paid Stripe subscription): then a
 * longer cycle of the same plan is an upgrade and a shorter one a downgrade,
 * as the backend decides in changeSubscriptionPlan.
 */
export function planChoice(
    current: { plan: PlanId; cycle: BillingCycle | null },
    target: { plan: PlanId; cycle: BillingCycle },
): 'current' | 'upgrade' | 'downgrade' {
    if (target.plan !== current.plan) {
        return PLANS[target.plan].rank > PLANS[current.plan].rank ? 'upgrade' : 'downgrade';
    }
    if (target.plan === 'FREE' || !current.cycle || target.cycle === current.cycle) return 'current';
    return CYCLE_MONTHS[target.cycle] > CYCLE_MONTHS[current.cycle] ? 'upgrade' : 'downgrade';
}

export function formatLimit(n: number | null): string {
    return n === null ? 'Ilimitado' : `${n}/mês`;
}

// ---------------------------------------------------------------------------
// Regras por plano: toda tela pergunta aqui, nunca compara a string do plano.
// Aceita o plano em qualquer formato ('empresarial', 'EMPRESARIAL', undefined).
// ---------------------------------------------------------------------------

type PlanHolder = { plan?: string | null } | null | undefined;

export function planOf(user: PlanHolder): PlanInfo {
    return PLANS[toPlanId(user?.plan)];
}

export const canUseReports = (user: PlanHolder) => planOf(user).reports;
export const canUseCustomLogo = (user: PlanHolder) => planOf(user).customLogo;
export const isFreePlan = (user: PlanHolder) => planOf(user).id === 'FREE';

// Limite mensal do usuário: o que o backend mandou (null = ilimitado) e,
// se o billing ainda não chegou, o limite do próprio plano.
export function monthlyLimitOf(user: PlanHolder & { billing?: { monthlyLimit: number | null } | null }): number | null {
    const fromBackend = user?.billing?.monthlyLimit;
    return fromBackend !== undefined ? fromBackend : planOf(user).monthlyDocuments;
}

// Documentos que ainda dá para gerar no mês; null = ilimitado.
export function remainingDocumentsOf(
    user: PlanHolder & { monthlyUsage?: number; billing?: { monthlyLimit: number | null } | null }
): number | null {
    const limit = monthlyLimitOf(user);
    if (limit === null) return null;
    return Math.max(0, limit - (user?.monthlyUsage ?? 0));
}

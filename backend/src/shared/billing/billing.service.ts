import { prisma } from '../db/prisma.ts';
import { Plan, User } from '@prisma/client';
import { isDowngrade } from '../plans/limits.ts';
import { notifyPlanChanged } from '../email/notifications.ts';

const CYCLE_DAYS = 30;

function addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + days);
    return d;
}

/**
 * Lazy apply: any authenticated request runs this to catch up on
 * scheduled downgrades and ciclo rollover. Replaces the need for a cron job.
 */
export async function syncBilling(user: User): Promise<User> {
    // A paid Stripe subscription is kept in sync by the webhook (plan,
    // period, scheduled changes). Applying them here too would change the
    // plan without Stripe and fight with the webhook.
    if (user.stripeSubscriptionId && user.plan !== 'FREE') return user;

    const now = new Date();
    let updated = user;

    // 1. Apply scheduled plan change if its date has passed
    if (user.scheduledPlan && user.scheduledPlanChangeAt && user.scheduledPlanChangeAt <= now) {
        updated = await prisma.user.update({
            where: { id: user.id },
            data: {
                plan: user.scheduledPlan,
                scheduledPlan: null,
                scheduledPlanChangeAt: null,
                currentPeriodStart: now,
                currentPeriodEnd: addDays(now, CYCLE_DAYS),
                monthlyUsage: 0,
            },
        });
        // The scheduled change (downgrade) just took effect.
        await notifyPlanChanged(updated, {
            fromPlan: user.plan,
            toPlan: updated.plan,
            kind: 'changed',
            effectiveAt: null,
        });
    } else if (user.currentPeriodEnd <= now) {
        // 2. Cycle rollover (no plan change pending) — reset usage
        updated = await prisma.user.update({
            where: { id: user.id },
            data: {
                currentPeriodStart: now,
                currentPeriodEnd: addDays(now, CYCLE_DAYS),
                monthlyUsage: 0,
            },
        });
    }

    return updated;
}

/**
 * Schedule a plan change. Upgrades apply immediately + reset cycle.
 * Downgrades are scheduled for currentPeriodEnd.
 */
export async function changePlan(user: User, target: Plan, actorId?: string): Promise<User> {
    if (target === user.plan) return user;

    const now = new Date();

    if (isDowngrade(user.plan, target)) {
        const updated = await prisma.user.update({
            where: { id: user.id },
            data: {
                scheduledPlan: target,
                scheduledPlanChangeAt: user.currentPeriodEnd,
            },
        });
        await prisma.planEvent.create({
            data: {
                userId: user.id,
                fromPlan: user.plan,
                toPlan: target,
                eventType: 'downgrade',
                actorId: actorId ?? user.id,
                metadata: { scheduledAt: user.currentPeriodEnd.toISOString() },
            },
        });
        await notifyPlanChanged(updated, {
            fromPlan: user.plan,
            toPlan: target,
            kind: 'scheduled',
            effectiveAt: user.currentPeriodEnd,
        });
        return updated;
    }

    const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
            plan: target,
            scheduledPlan: null,
            scheduledPlanChangeAt: null,
            currentPeriodStart: now,
            currentPeriodEnd: addDays(now, CYCLE_DAYS),
            monthlyUsage: 0,
        },
    });
    await prisma.planEvent.create({
        data: {
            userId: user.id,
            fromPlan: user.plan,
            toPlan: target,
            eventType: 'upgrade',
            actorId: actorId ?? user.id,
        },
    });
    await notifyPlanChanged(updated, { fromPlan: user.plan, toPlan: target, kind: 'changed', effectiveAt: null });
    return updated;
}

export async function cancelScheduledPlanChange(user: User): Promise<User> {
    return prisma.user.update({
        where: { id: user.id },
        data: { scheduledPlan: null, scheduledPlanChangeAt: null },
    });
}

/**
 * Reserva uma vaga na cota do mês de forma atômica: só incrementa se ainda
 * houver espaço (monthlyUsage < limit). Devolve false quando a cota acabou,
 * inclusive se dois pedidos simultâneos disputarem a última vaga.
 */
export async function reserveUsageSlot(userId: string, limit: number): Promise<boolean> {
    if (!Number.isFinite(limit)) {
        await prisma.user.update({ where: { id: userId }, data: { monthlyUsage: { increment: 1 } } });
        return true;
    }
    const { count } = await prisma.user.updateMany({
        where: { id: userId, monthlyUsage: { lt: limit } },
        data: { monthlyUsage: { increment: 1 } },
    });
    return count > 0;
}

/** Devolve a vaga reservada quando a criação do documento falha. */
export async function releaseUsageSlot(userId: string): Promise<void> {
    await prisma.user.updateMany({
        where: { id: userId, monthlyUsage: { gt: 0 } },
        data: { monthlyUsage: { decrement: 1 } },
    });
}

export async function incrementUsage(userId: string): Promise<User> {
    return prisma.user.update({
        where: { id: userId },
        data: { monthlyUsage: { increment: 1 } },
    });
}

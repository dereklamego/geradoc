import { IDocument } from '@/types';

export interface MonthlyRevenuePoint {
    key: string; // e.g. "2026-03"
    label: string; // e.g. "mar"
    total: number;
}

export interface DocumentTypeSlice {
    type: IDocument['type'];
    count: number;
    value: number;
}

// Controls which documents count toward the outlook cards and the type breakdown.
// 'all' = entire history; { year, month } = one specific calendar month (month is 1-12).
export type PeriodFilter = 'all' | { year: number; month: number };

const monthLabelFmt = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const monthNameFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

function monthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function matchesPeriod(doc: IDocument, period: PeriodFilter): boolean {
    if (period === 'all') return true;
    const d = new Date(doc.date);
    return d.getFullYear() === period.year && d.getMonth() + 1 === period.month;
}

// Calendar years that have at least one document, most recent first. Always
// includes the current year so the picker has something to select even for a
// brand-new account with no documents yet.
export function buildYearOptions(documents: IDocument[]): number[] {
    const years = new Set<number>([new Date().getFullYear()]);
    for (const doc of documents) years.add(new Date(doc.date).getFullYear());
    return Array.from(years).sort((a, b) => b - a);
}

export const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
    monthNameFmt.format(new Date(2000, i, 1))
);

export function currentPeriod(): { year: number; month: number } {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

// Sum of Recibo values per month, for the last `months` months (oldest first).
// Months with no revenue still appear as zero, so the trend line reads correctly.
// Always shows a fixed trailing window, independent of the page's period filter.
export function buildMonthlyRevenue(documents: IDocument[], months = 6): MonthlyRevenuePoint[] {
    const now = new Date();
    const points: MonthlyRevenuePoint[] = [];

    for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = monthLabelFmt.format(d).replace('.', '');
        points.push({ key: monthKey(d), label, total: 0 });
    }

    const byKey = new Map(points.map((p) => [p.key, p]));
    for (const doc of documents) {
        if (doc.type !== 'Recibo') continue;
        const point = byKey.get(monthKey(new Date(doc.date)));
        if (point) point.total += doc.value;
    }

    return points;
}

export type MonthlyActivityPoint = { key: string; label: string } & Record<IDocument['type'], number>;

// Quantos documentos de cada tipo foram gerados por mês, nos últimos `months` meses.
export function buildMonthlyActivity(documents: IDocument[], months = 6): MonthlyActivityPoint[] {
    const now = new Date();
    const points: MonthlyActivityPoint[] = [];

    for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = monthLabelFmt.format(d).replace('.', '');
        points.push({ key: monthKey(d), label, 'Orçamento': 0, OS: 0, Recibo: 0 });
    }

    const byKey = new Map(points.map((p) => [p.key, p]));
    for (const doc of documents) {
        const point = byKey.get(monthKey(new Date(doc.date)));
        if (point && doc.type in point) point[doc.type] += 1;
    }

    return points;
}

export interface RevenueOutlook {
    awaitingPayment: number; // OS accepted/in progress, not yet paid (turned into a Recibo)
    forecast: number; // Orçamentos still awaiting client approval — not a commitment yet
}

// Splits what's not-yet-received into money that's actually expected soon (accepted
// service orders) vs. money that's only a proposal (quotes not yet approved by the client).
export function calculateRevenueOutlook(documents: IDocument[], period: PeriodFilter): RevenueOutlook {
    let awaitingPayment = 0;
    let forecast = 0;

    for (const doc of documents) {
        if (!matchesPeriod(doc, period)) continue;
        if (doc.type === 'OS' && doc.status !== 'Finalizado') {
            awaitingPayment += doc.value;
        } else if (doc.type === 'Orçamento' && doc.status !== 'Finalizado') {
            forecast += doc.value;
        }
    }

    return { awaitingPayment, forecast };
}

// Document count + value by type within the given period.
export function buildDocumentTypeBreakdown(documents: IDocument[], period: PeriodFilter): DocumentTypeSlice[] {
    const slices = new Map<IDocument['type'], DocumentTypeSlice>();

    for (const doc of documents) {
        if (!matchesPeriod(doc, period)) continue;
        const slice = slices.get(doc.type) ?? { type: doc.type, count: 0, value: 0 };
        slice.count += 1;
        slice.value += doc.value;
        slices.set(doc.type, slice);
    }

    return Array.from(slices.values());
}

// ---------------------------------------------------------------------------
// Relatórios simples: cada função responde uma pergunta do dia a dia.
// ---------------------------------------------------------------------------

export function filterByPeriod(documents: IDocument[], period: PeriodFilter): IDocument[] {
    return documents.filter((doc) => matchesPeriod(doc, period));
}

// O mês anterior ao período escolhido; null quando o período é "todo o período".
export function previousPeriod(period: PeriodFilter): { year: number; month: number } | null {
    if (period === 'all') return null;
    return period.month === 1
        ? { year: period.year - 1, month: 12 }
        : { year: period.year, month: period.month - 1 };
}

export interface PeriodSummary {
    received: number; // soma dos recibos
    receipts: number; // quantidade de recibos
    averageReceipt: number; // valor médio por recibo
    quoted: number; // soma dos orçamentos
    quotes: number;
    approvedQuotes: number; // orçamentos aprovados ou finalizados
    approvalRate: number | null; // approvedQuotes / quotes; null sem orçamentos
    orders: number; // quantidade de OS
    ordersValue: number; // soma das OS
}

export function summarize(documents: IDocument[]): PeriodSummary {
    const s: PeriodSummary = {
        received: 0, receipts: 0, averageReceipt: 0,
        quoted: 0, quotes: 0, approvedQuotes: 0, approvalRate: null,
        orders: 0, ordersValue: 0,
    };
    for (const doc of documents) {
        if (doc.type === 'Recibo') {
            s.received += doc.value;
            s.receipts += 1;
        } else if (doc.type === 'Orçamento') {
            s.quoted += doc.value;
            s.quotes += 1;
            if (doc.status === 'Aprovado' || doc.status === 'Finalizado') s.approvedQuotes += 1;
        } else if (doc.type === 'OS') {
            s.orders += 1;
            s.ordersValue += doc.value;
        }
    }
    s.averageReceipt = s.receipts > 0 ? s.received / s.receipts : 0;
    s.approvalRate = s.quotes > 0 ? s.approvedQuotes / s.quotes : null;
    return s;
}

export interface RankRow {
    key: string;
    label: string;
    value: number; // em reais
    count: number;
}

// Clientes que mais pagaram (soma dos recibos), do maior para o menor.
export function topClients(documents: IDocument[], limit = 5): RankRow[] {
    const rows = new Map<string, RankRow>();
    for (const doc of documents) {
        if (doc.type !== 'Recibo') continue;
        const key = doc.clientId || doc.clientName;
        const row = rows.get(key) ?? { key, label: doc.clientName || 'Sem nome', value: 0, count: 0 };
        row.value += doc.value;
        row.count += 1;
        rows.set(key, row);
    }
    return Array.from(rows.values()).sort((a, b) => b.value - a.value).slice(0, limit);
}

// Serviços que mais aparecem em recibos e ordens de serviço (o que foi de fato feito).
export function topServices(documents: IDocument[], limit = 5): RankRow[] {
    const rows = new Map<string, RankRow>();
    for (const doc of documents) {
        if (doc.type === 'Orçamento') continue;
        for (const item of doc.items ?? []) {
            const label = (item.name || '').trim();
            if (!label) continue;
            const key = label.toLocaleLowerCase('pt-BR');
            const row = rows.get(key) ?? { key, label, value: 0, count: 0 };
            const qty = Number(item.quantity) || 1;
            row.value += (Number(item.price) || 0) * qty;
            row.count += qty;
            rows.set(key, row);
        }
    }
    return Array.from(rows.values()).sort((a, b) => b.count - a.count || b.value - a.value).slice(0, limit);
}

// Planilha do período para abrir no Excel (separador ";" e vírgula decimal, padrão brasileiro).
export function documentsToCsv(documents: IDocument[]): string {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = ['Número', 'Tipo', 'Cliente', 'Data', 'Valor', 'Situação'];
    const lines = documents.map((doc) =>
        [
            String(doc.documentNumber ?? ''),
            doc.type === 'OS' ? 'Ordem de serviço' : doc.type,
            esc(doc.clientName ?? ''),
            new Date(doc.date).toLocaleDateString('pt-BR'),
            doc.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            doc.status ?? '',
        ].join(';')
    );
    return '﻿' + [header.join(';'), ...lines].join('\r\n');
}

export function periodLabel(period: PeriodFilter): string {
    if (period === 'all') return 'todo o período';
    return `${MONTH_NAMES[period.month - 1]} de ${period.year}`;
}

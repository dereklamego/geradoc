import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Download, Loader2 } from 'lucide-react';
import { useUser } from '@/store/useAppStore';
import { canUseReports } from '@/lib/plans';
import { useDocuments } from '@/hooks/use-api';
import { Button } from '@/components/ui/button';
import { RevenueTrendChart } from '@/components/documents/RevenueTrendChart';
import { PeriodFilter } from '@/components/documents/PeriodFilter';
import { BarList } from '@/components/reports/BarList';
import { DocumentTypeChart } from '@/components/reports/DocumentTypeChart';
import { MonthlyActivityChart } from '@/components/reports/MonthlyActivityChart';
import {
    buildMonthlyRevenue,
    buildMonthlyActivity,
    buildDocumentTypeBreakdown,
    calculateRevenueOutlook,
    buildYearOptions,
    currentPeriod,
    documentsToCsv,
    filterByPeriod,
    periodLabel,
    previousPeriod,
    summarize,
    topClients,
    topServices,
    PeriodFilter as PeriodFilterValue,
} from '@/lib/dashboard-metrics';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const pct = (n: number) => `${Math.round(n * 100)}%`;

// Um indicador pequeno: rótulo, número grande e uma linha de contexto.
function Kpi({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) {
    return (
        <div className="bg-card p-5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-[26px] font-extrabold leading-none tracking-tight tabular-nums">{value}</dd>
            {note && <dd className="mt-2 text-sm text-muted-foreground">{note}</dd>}
        </div>
    );
}

// Um bloco de relatório: título em forma de pergunta, uma linha explicando, e o conteúdo.
function Block({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
    return (
        <section className="rounded-lg border bg-card p-5 md:p-6">
            <h3 className="text-xl">{title}</h3>
            <p className="mt-1 text-muted-foreground">{hint}</p>
            <div className="mt-5">{children}</div>
        </section>
    );
}

// Diferença em relação ao mês anterior, dita em palavras.
function Versus({ now, before }: { now: number; before: number }) {
    if (now === 0 && before === 0) return null;
    const diff = now - before;
    if (diff === 0) return <p className="mt-2 text-sm text-muted-foreground">Igual ao mês anterior.</p>;
    const up = diff > 0;
    return (
        <p className={`mt-2 text-sm font-medium ${up ? 'text-primary' : 'text-muted-foreground'}`}>
            {up ? '▲' : '▼'} {brl(Math.abs(diff))} {up ? 'a mais' : 'a menos'} que no mês anterior
        </p>
    );
}

const Reports = () => {
    const user = useUser();
    const [period, setPeriod] = useState<PeriodFilterValue>(currentPeriod());
    // limit=200: histórico suficiente para os seis meses do gráfico e para os rankings.
    const { data: docsResponse, isLoading } = useDocuments({ limit: 200 });
    const documents = useMemo(() => docsResponse?.items || [], [docsResponse]);

    const yearOptions = useMemo(() => buildYearOptions(documents), [documents]);
    const inPeriod = useMemo(() => filterByPeriod(documents, period), [documents, period]);
    const prev = previousPeriod(period);
    const summary = useMemo(() => summarize(inPeriod), [inPeriod]);
    const prevSummary = useMemo(() => (prev ? summarize(filterByPeriod(documents, prev)) : null), [documents, prev?.year, prev?.month]);

    if (!canUseReports(user)) {
        return <Navigate to="/app/assinatura" replace />;
    }

    const monthly = buildMonthlyRevenue(documents);
    const activity = buildMonthlyActivity(documents);
    const byType = buildDocumentTypeBreakdown(documents, period);
    const { awaitingPayment, forecast } = calculateRevenueOutlook(documents, period);
    const clients = topClients(inPeriod);
    const services = topServices(inPeriod);
    const label = periodLabel(period);

    const downloadCsv = () => {
        const blob = new Blob([documentsToCsv(inPeriod)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = period === 'all' ? 'mestredocs-documentos.csv' : `mestredocs-${period.year}-${String(period.month).padStart(2, '0')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <PeriodFilter value={period} onChange={setPeriod} years={yearOptions} />
                <Button variant="outline" onClick={downloadCsv} disabled={inPeriod.length === 0}>
                    <Download className="h-4 w-4" />
                    Baixar planilha
                </Button>
            </div>

            {isLoading ? (
                <div className="flex h-48 items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : (
                <>
                    <section aria-label={`Resumo de ${label}`}>
                        <dl className="grid grid-cols-1 divide-y rounded-lg border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            <div className="p-5">
                                <dt className="text-muted-foreground">Recebido em {label}</dt>
                                <dd className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums">
                                    {brl(summary.received)}
                                </dd>
                                <dd className="mt-2 text-sm text-muted-foreground">{plural(summary.receipts, 'recibo', 'recibos')}</dd>
                                {prevSummary && (
                                    <dd><Versus now={summary.received} before={prevSummary.received} /></dd>
                                )}
                            </div>
                            <div className="p-5">
                                <dt className="text-muted-foreground">A receber</dt>
                                <dd className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums">
                                    {brl(awaitingPayment)}
                                </dd>
                                <dd className="mt-2 text-sm text-muted-foreground">
                                    Ordens de serviço ainda não finalizadas
                                </dd>
                            </div>
                            <div className="p-5">
                                <dt className="text-muted-foreground">Em orçamentos</dt>
                                <dd className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums">
                                    {brl(forecast)}
                                </dd>
                                <dd className="mt-2 text-sm text-muted-foreground">
                                    Esperando o cliente aprovar
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section aria-label={`Indicadores de ${label}`}>
                        <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
                            <Kpi
                                label="Orçamentos emitidos"
                                value={String(summary.quotes)}
                                note={`${brl(summary.quoted)} em propostas`}
                            />
                            <Kpi
                                label="Taxa de aprovação"
                                value={summary.approvalRate === null ? '—' : pct(summary.approvalRate)}
                                note={
                                    summary.quotes > 0
                                        ? `${summary.approvedQuotes} de ${plural(summary.quotes, 'orçamento aprovado', 'orçamentos aprovados')}`
                                        : 'Nenhum orçamento no período'
                                }
                            />
                            <Kpi
                                label="Ordens de serviço"
                                value={String(summary.orders)}
                                note={`${brl(summary.ordersValue)} em serviços`}
                            />
                            <Kpi
                                label="Valor médio por recibo"
                                value={summary.receipts > 0 ? brl(summary.averageReceipt) : '—'}
                                note={
                                    prevSummary && prevSummary.receipts > 0
                                        ? `Mês anterior: ${brl(prevSummary.averageReceipt)}`
                                        : plural(summary.receipts, 'recibo', 'recibos')
                                }
                            />
                        </dl>
                    </section>

                    <Block title="Quanto entrou por mês?" hint="Soma dos recibos nos últimos seis meses. O mês atual está em verde forte.">
                        <RevenueTrendChart data={monthly} />
                    </Block>

                    <div className="grid gap-6 lg:grid-cols-2">
                        <Block title="Como se dividem seus documentos?" hint={`Orçamentos, ordens de serviço e recibos em ${label}.`}>
                            <DocumentTypeChart data={byType} />
                        </Block>

                        <Block title="Quanto movimento por mês?" hint="Documentos gerados de cada tipo nos últimos seis meses.">
                            <MonthlyActivityChart data={activity} />
                        </Block>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2">
                        <Block title="Quem mais pagou?" hint={`Clientes com mais dinheiro em recibos, em ${label}.`}>
                            <BarList
                                empty="Nenhum recibo neste período."
                                rows={clients.map((c) => ({
                                    key: c.key,
                                    label: c.label,
                                    value: c.value,
                                    display: brl(c.value),
                                    note: plural(c.count, 'recibo', 'recibos'),
                                }))}
                            />
                        </Block>

                        <Block title="Qual serviço mais sai?" hint={`Os serviços que mais aparecem em ordens de serviço e recibos, em ${label}.`}>
                            <BarList
                                empty="Nenhum serviço registrado neste período."
                                rows={services.map((s) => ({
                                    key: s.key,
                                    label: s.label,
                                    value: s.count,
                                    display: plural(s.count, 'vez', 'vezes'),
                                    note: `${brl(s.value)} no total`,
                                }))}
                            />
                        </Block>
                    </div>

                </>
            )}
        </div>
    );
};

export default Reports;

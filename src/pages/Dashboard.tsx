import { Link, useNavigate } from 'react-router-dom';
import { useUser } from '@/store/useAppStore';
import { Loader2, ArrowRight, UserPlus, ChartNoAxesCombined } from 'lucide-react';
import {
    buildDocumentTypeBreakdown,
    buildMonthlyRevenue,
    currentPeriod,
    filterByPeriod,
    previousPeriod,
    summarize,
} from '@/lib/dashboard-metrics';
import { RevenueTrendChart } from '@/components/documents/RevenueTrendChart';
import { DocumentTypeChart } from '@/components/reports/DocumentTypeChart';
import { useClients, useDocuments } from '@/hooks/use-api';
import { canUseReports, isFreePlan, monthlyLimitOf } from '@/lib/plans';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Os três documentos que o MestreDocs faz. Cada atalho abre o gerador já no tipo.
const START = [
    { tipo: 'Orçamento', title: 'Orçamento', text: 'Antes do serviço: o preço para o cliente aprovar.' },
    { tipo: 'OS', title: 'Ordem de serviço', text: 'Na hora do serviço: o que vai ser feito e quando.' },
    { tipo: 'Recibo', title: 'Recibo', text: 'Depois do serviço: o comprovante do que foi pago.' },
] as const;

const TYPE_LABEL: Record<string, string> = { 'Orçamento': 'Orçamento', OS: 'Ordem de serviço', Recibo: 'Recibo' };

const Dashboard = () => {
    const navigate = useNavigate();
    // Única fonte do usuário: o store (atualizado por fetchMe). Não misturar com a
    // resposta crua de /auth/me, que traz o plano em maiúsculas.
    const user = useUser();
    const { data: clients = [], isLoading: isLoadingClients } = useClients();
    // Mesmo pedido da tela de relatórios (limit 200): os totais do mês contam tudo, não só os últimos.
    const { data: docsResponse, isLoading: isLoadingDocs } = useDocuments({ limit: 200 });
    const documents = docsResponse?.items || [];

    const usageCount = user?.monthlyUsage ?? 0;
    const usageLimit = monthlyLimitOf(user) ?? 0;
    const usagePercentage = usageLimit > 0 ? Math.min(100, (usageCount / usageLimit) * 100) : 0;
    const isFree = isFreePlan(user);

    const recent = documents.slice(0, 5);
    const thisMonth = summarize(filterByPeriod(documents, currentPeriod()));
    const lastMonth = summarize(filterByPeriod(documents, previousPeriod(currentPeriod())!));
    const isBusiness = canUseReports(user);
    const firstName = user?.name?.split(' ')[0];
    const monthly = isBusiness ? buildMonthlyRevenue(documents) : [];
    const byType = isBusiness ? buildDocumentTypeBreakdown(documents, currentPeriod()) : [];

    return (
        <div className="space-y-10 animate-in fade-in duration-500">
            <section aria-labelledby="gerar-titulo">
                <h2 id="gerar-titulo" className="text-[28px] md:text-[32px] leading-tight">
                    {firstName ? `${firstName}, o que vai gerar agora?` : 'O que vai gerar agora?'}
                </h2>
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                    {START.map((s, i) => (
                        <Link
                            key={s.tipo}
                            to={`/app/gerador?tipo=${encodeURIComponent(s.tipo)}`}
                            className={`group flex min-h-[128px] flex-col justify-between rounded-lg p-5 transition-[background-color,transform] active:scale-[0.99] ${
                                i === 0
                                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                                    : 'bg-card text-foreground border hover:bg-accent'
                            }`}
                        >
                            <span className="flex items-center justify-between text-[22px] font-extrabold tracking-tight">
                                {s.title}
                                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                            </span>
                            <span className={i === 0 ? 'text-primary-foreground/90' : 'text-muted-foreground'}>{s.text}</span>
                        </Link>
                    ))}
                </div>

                {isFree && (
                    <div className="mt-4 flex flex-col gap-3 rounded-lg bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex-1">
                            <p className="font-medium">
                                Você usou {usageCount} de {usageLimit} documentos grátis este mês.
                            </p>
                            <div
                                className="mt-2 h-2 w-full max-w-sm rounded-full bg-background"
                                role="progressbar"
                                aria-valuenow={usageCount}
                                aria-valuemin={0}
                                aria-valuemax={usageLimit}
                                aria-label="Documentos usados no mês"
                            >
                                <div
                                    className={`h-2 rounded-full ${usagePercentage >= 100 ? 'bg-secondary' : 'bg-primary'}`}
                                    style={{ width: `${usagePercentage}%` }}
                                />
                            </div>
                        </div>
                        <Link to="/app/assinatura" className="font-bold text-primary underline-offset-4 hover:underline">
                            Ver planos com mais documentos
                        </Link>
                    </div>
                )}
            </section>

            {isLoadingClients || isLoadingDocs ? (
                <div className="flex h-48 items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : (
                <>
                    <section aria-labelledby="numeros-titulo">
                        <h2 id="numeros-titulo" className="sr-only">Seus números</h2>
                        <dl className="grid grid-cols-1 divide-y rounded-lg border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            <div className="p-5">
                                <dt className="text-muted-foreground">Documentos gerados</dt>
                                <dd className="mt-1 text-[36px] font-extrabold leading-none tracking-tight tabular-nums">{docsResponse?.total ?? documents.length}</dd>
                            </div>
                            <div className="p-5">
                                <dt className="text-muted-foreground">Recebido este mês</dt>
                                <dd className="mt-1 text-[36px] font-extrabold leading-none tracking-tight tabular-nums">{brl(thisMonth.received)}</dd>
                                {lastMonth.received > 0 && (
                                    <dd className="mt-2 text-sm text-muted-foreground">Mês passado: {brl(lastMonth.received)}</dd>
                                )}
                            </div>
                            <div className="p-5">
                                <dt className="text-muted-foreground">Clientes cadastrados</dt>
                                <dd className="mt-1 flex items-end justify-between gap-3">
                                    <span className="text-[36px] font-extrabold leading-none tracking-tight tabular-nums">{clients.length}</span>
                                    <Link to="/app/clientes" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline underline-offset-4">
                                        <UserPlus className="h-4 w-4" /> Cadastrar
                                    </Link>
                                </dd>
                            </div>
                        </dl>
                    </section>

                    {isBusiness ? (
                        <section aria-labelledby="relatorios-titulo">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <h2 id="relatorios-titulo" className="text-[22px]">Como vai o seu negócio</h2>
                                    <p className="mt-1 text-muted-foreground">Um resumo dos relatórios. O detalhe completo fica na página de Relatórios.</p>
                                </div>
                                <Link
                                    to="/app/relatorios"
                                    className="group inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 font-bold text-primary-foreground transition-colors hover:bg-primary/90"
                                >
                                    <ChartNoAxesCombined className="h-4 w-4" />
                                    Ver relatórios completos
                                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                </Link>
                            </div>

                            <div className="mt-4 grid gap-6 lg:grid-cols-5">
                                <div className="rounded-lg border bg-card p-5 lg:col-span-3">
                                    <h3 className="font-bold">Quanto entrou por mês</h3>
                                    <p className="mb-4 text-sm text-muted-foreground">Recibos dos últimos seis meses.</p>
                                    <RevenueTrendChart data={monthly} />
                                </div>
                                <div className="rounded-lg border bg-card p-5 lg:col-span-2">
                                    <h3 className="font-bold">Documentos deste mês</h3>
                                    <p className="mb-4 text-sm text-muted-foreground">Divisão por tipo.</p>
                                    <DocumentTypeChart data={byType} compact />
                                </div>
                            </div>
                        </section>
                    ) : (
                        <Link
                            to="/app/assinatura"
                            className="group flex flex-col gap-4 rounded-lg border-2 border-primary/30 bg-primary/5 p-6 transition-colors hover:bg-primary/10 sm:flex-row sm:items-center"
                        >
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15">
                                <ChartNoAxesCombined className="h-6 w-6 text-primary" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-lg font-bold">Veja como vai o seu negócio em gráficos</span>
                                <span className="block text-muted-foreground">
                                    Quanto entrou por mês, taxa de aprovação dos orçamentos, quem mais pagou e qual serviço mais sai. Vem no plano Empresarial.
                                </span>
                            </span>
                            <span className="inline-flex items-center gap-2 font-bold text-primary">
                                Conhecer o plano
                                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                            </span>
                        </Link>
                    )}

                    <section aria-labelledby="ultimos-titulo">
                        <div className="flex items-end justify-between gap-4">
                            <h2 id="ultimos-titulo" className="text-[22px]">Últimos documentos</h2>
                            {recent.length > 0 && (
                                <Link to="/app/documentos" className="font-bold text-primary hover:underline underline-offset-4">
                                    Ver todos
                                </Link>
                            )}
                        </div>

                        {recent.length > 0 ? (
                            <ul className="mt-4 divide-y rounded-lg border bg-card">
                                {recent.map((doc) => (
                                    <li key={doc.id}>
                                        <button
                                            type="button"
                                            onClick={() => navigate('/app/documentos')}
                                            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-accent/60"
                                        >
                                            <span className="min-w-0">
                                                <span className="block truncate font-bold">{doc.clientName}</span>
                                                <span className="block text-sm text-muted-foreground">
                                                    {TYPE_LABEL[doc.type] ?? doc.type} · {new Date(doc.date).toLocaleDateString('pt-BR')}
                                                </span>
                                            </span>
                                            <span className="shrink-0 font-bold tabular-nums">{brl(doc.value)}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="mt-4 rounded-lg border bg-card p-6">
                                <p className="font-bold">Nenhum documento ainda.</p>
                                <p className="mt-1 text-muted-foreground">
                                    Escolha um dos três tipos acima. Leva uns dois minutos e o PDF fica guardado aqui.
                                </p>
                            </div>
                        )}
                    </section>
                </>
            )}
        </div>
    );
};

export default Dashboard;

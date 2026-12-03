import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DocumentTypeSlice } from '@/lib/dashboard-metrics';
import { TYPE_COLORS, TYPE_LABEL_PLURAL, TYPE_ORDER } from './type-colors';

type Metric = 'count' | 'value';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

interface DocumentTypeChartProps {
    data: DocumentTypeSlice[];
    /** Esconde a troca Quantidade/Valor (usado no resumo da tela inicial). */
    compact?: boolean;
}

// Rosca com a divisão dos documentos por tipo, em quantidade ou em valor.
export function DocumentTypeChart({ data, compact = false }: DocumentTypeChartProps) {
    const [metric, setMetric] = useState<Metric>('count');

    const slices = TYPE_ORDER.map(
        (type) => data.find((d) => d.type === type) ?? { type, count: 0, value: 0 }
    ).map((s) => ({ ...s, amount: metric === 'value' ? s.value : s.count }));
    const total = slices.reduce((acc, s) => acc + s.amount, 0);

    const show = (amount: number) => (metric === 'value' ? brl(amount) : String(amount));

    return (
        <div>
            {!compact && (
                <Tabs value={metric} onValueChange={(v) => setMetric(v as Metric)} className="mb-4">
                    <TabsList className="h-9">
                        <TabsTrigger value="count" className="px-3">Quantidade</TabsTrigger>
                        <TabsTrigger value="value" className="px-3">Valor (R$)</TabsTrigger>
                    </TabsList>
                </Tabs>
            )}

            {total > 0 ? (
                <div className="flex flex-col items-center gap-5 sm:flex-row">
                    <div className="relative h-[180px] w-[180px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={slices.filter((s) => s.amount > 0)}
                                    dataKey="amount"
                                    nameKey="type"
                                    innerRadius={58}
                                    outerRadius={86}
                                    paddingAngle={2}
                                    isAnimationActive={false}
                                >
                                    {slices.filter((s) => s.amount > 0).map((s) => (
                                        <Cell key={s.type} fill={TYPE_COLORS[s.type]} stroke="none" />
                                    ))}
                                </Pie>
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-xl font-extrabold leading-none tabular-nums">{show(total)}</span>
                            <span className="mt-1 text-xs text-muted-foreground">
                                {metric === 'value' ? 'no total' : total === 1 ? 'documento' : 'documentos'}
                            </span>
                        </div>
                    </div>

                    <ul className="w-full flex-1 divide-y">
                        {slices.map((s) => (
                            <li key={s.type} className="flex items-center justify-between gap-3 py-2.5">
                                <span className="flex min-w-0 items-center gap-2">
                                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: TYPE_COLORS[s.type] }} />
                                    <span className="truncate">{TYPE_LABEL_PLURAL[s.type]}</span>
                                </span>
                                <span className="shrink-0 text-right">
                                    <span className="font-bold tabular-nums">{show(s.amount)}</span>
                                    <span className="ml-2 text-sm text-muted-foreground tabular-nums">
                                        {Math.round((s.amount / total) * 100)}%
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <p className="py-6 text-muted-foreground">Nenhum documento neste período.</p>
            )}
        </div>
    );
}

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MonthlyActivityPoint } from '@/lib/dashboard-metrics';
import { TYPE_COLORS, TYPE_LABEL_PLURAL, TYPE_ORDER } from './type-colors';

interface TooltipEntry {
    dataKey?: string | number;
    value?: number;
    color?: string;
}

function ActivityTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border bg-card px-3 py-2 text-sm">
            <p className="capitalize text-muted-foreground">{label}</p>
            {[...payload].reverse().map((p) => (
                <p key={String(p.dataKey)} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                    {TYPE_LABEL_PLURAL[p.dataKey as keyof typeof TYPE_LABEL_PLURAL]}:
                    <span className="font-bold tabular-nums">{p.value}</span>
                </p>
            ))}
        </div>
    );
}

// Barras empilhadas: quantos orçamentos, OS e recibos saíram em cada mês.
export function MonthlyActivityChart({ data }: { data: MonthlyActivityPoint[] }) {
    const hasData = data.some((p) => TYPE_ORDER.some((t) => p[t] > 0));

    if (!hasData) {
        return <p className="py-6 text-muted-foreground">Quando você gerar documentos, o movimento de cada mês aparece aqui.</p>;
    }

    return (
        <div>
            <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            tick={{ fontSize: 13, fill: 'hsl(var(--muted-foreground))' }}
                        />
                        <YAxis
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                            width={32}
                            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        />
                        <Tooltip content={<ActivityTooltip />} cursor={{ fill: 'hsl(var(--muted))' }} />
                        {TYPE_ORDER.map((type, i) => (
                            <Bar
                                key={type}
                                dataKey={type}
                                stackId="docs"
                                fill={TYPE_COLORS[type]}
                                maxBarSize={48}
                                radius={i === TYPE_ORDER.length - 1 ? [4, 4, 0, 0] : 0}
                                isAnimationActive={false}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                {TYPE_ORDER.map((type) => (
                    <li key={type} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TYPE_COLORS[type] }} />
                        {TYPE_LABEL_PLURAL[type]}
                    </li>
                ))}
            </ul>
        </div>
    );
}

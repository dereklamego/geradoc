import { Bar, BarChart, Cell, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MonthlyRevenuePoint } from '@/lib/dashboard-metrics';

const brl = (value: number) =>
    value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function MonthTooltip({ active, payload, label }: any) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-md border bg-card px-3 py-2 text-sm">
            <p className="capitalize text-muted-foreground">{label}</p>
            <p className="font-bold tabular-nums">{brl(payload[0].value)}</p>
        </div>
    );
}

// Uma barra por mês, a do mês atual em verde cheio e as anteriores mais claras.
export function RevenueTrendChart({ data }: { data: MonthlyRevenuePoint[] }) {
    const hasRevenue = data.some((p) => p.total > 0);
    const lastKey = data[data.length - 1]?.key;

    if (!hasRevenue) {
        return (
            <p className="py-6 text-muted-foreground">
                Quando você gerar recibos, o quanto entrou em cada mês aparece aqui.
            </p>
        );
    }

    return (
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
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                        tickFormatter={(v) => brl(v)}
                        width={76}
                    />
                    <Tooltip content={<MonthTooltip />} cursor={{ fill: 'hsl(var(--muted))' }} />
                    <Bar
                        dataKey="total"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={48}
                        isAnimationActive={false}
                    >
                        {data.map((p) => (
                            <Cell
                                key={p.key}
                                fill={p.key === lastKey ? 'hsl(var(--primary))' : 'hsl(var(--primary) / 0.4)'}
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

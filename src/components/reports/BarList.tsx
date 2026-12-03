// Lista com barra: o jeito mais fácil de comparar números no celular.
// Cada linha mostra o nome, o valor e uma barra do tamanho proporcional.
export interface BarListRow {
    key: string;
    label: string;
    value: number;
    display: string;
    note?: string;
}

interface BarListProps {
    rows: BarListRow[];
    empty: string;
}

export function BarList({ rows, empty }: BarListProps) {
    const max = Math.max(0, ...rows.map((r) => r.value));

    if (rows.length === 0 || max === 0) {
        return <p className="py-6 text-muted-foreground">{empty}</p>;
    }

    return (
        <ol className="space-y-4">
            {rows.map((row) => (
                <li key={row.key}>
                    <div className="flex items-baseline justify-between gap-4">
                        <span className="min-w-0 truncate font-bold">{row.label}</span>
                        <span className="shrink-0 font-bold tabular-nums">{row.display}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-muted" aria-hidden="true">
                        <div
                            className="h-2 rounded-full bg-primary"
                            style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
                        />
                    </div>
                    {row.note && <p className="mt-1 text-sm text-muted-foreground">{row.note}</p>}
                </li>
            ))}
        </ol>
    );
}

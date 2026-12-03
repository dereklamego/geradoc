import { IDocument } from '@/types';

// A mesma cor para cada tipo em todos os gráficos: recibo (dinheiro que entrou) em verde,
// orçamento (proposta) em âmbar, ordem de serviço em grafite.
export const TYPE_COLORS: Record<IDocument['type'], string> = {
    'Orçamento': 'hsl(var(--secondary))',
    OS: 'hsl(var(--foreground) / 0.55)',
    Recibo: 'hsl(var(--primary))',
};

export const TYPE_LABEL_PLURAL: Record<IDocument['type'], string> = {
    'Orçamento': 'Orçamentos',
    OS: 'Ordens de serviço',
    Recibo: 'Recibos',
};

export const TYPE_ORDER: IDocument['type'][] = ['Orçamento', 'OS', 'Recibo'];

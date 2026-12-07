// Transactional e-mail templates. Each builder returns subject + HTML + plain
// text. The look follows the platform: green primary, navy text, orange accent,
// Nunito headings / Inter body (src/index.css), with web-safe fallbacks because
// most mail clients ignore web fonts. Layout is table-based on purpose — it is
// the only thing Outlook and Gmail render consistently.

export interface EmailContent {
    subject: string;
    html: string;
    text: string;
}

// Brand tokens, converted from the HSL values in src/index.css.
const COLOR = {
    green: '#6AC059', // --primary
    greenDark: '#2F8F46', // button background: white text needs the darker green
    navy: '#202E3C', // --foreground
    orange: '#F5A824', // --secondary
    muted: '#62717F', // --muted-foreground
    border: '#DCE4E8', // --border
    page: '#F4F7F8', // --muted
    card: '#FFFFFF',
    dangerBg: '#FDECEC',
    dangerText: '#B42318',
};

const FONT_BODY = "Inter, 'Segoe UI', Arial, Helvetica, sans-serif";
const FONT_DISPLAY = "Nunito, 'Segoe UI', Arial, Helvetica, sans-serif";

const PLAN_LABEL: Record<string, string> = {
    FREE: 'Gratuito',
    PROFISSIONAL: 'Profissional',
    EMPRESARIAL: 'Empresarial',
};

const PLAN_DOCS: Record<string, string> = {
    FREE: '5 documentos por mês',
    PROFISSIONAL: '30 documentos por mês',
    EMPRESARIAL: 'Documentos ilimitados',
};

const CYCLE_LABEL: Record<string, string> = {
    monthly: 'Mensal',
    quarterly: 'Trimestral',
    yearly: 'Anual',
};

export function planLabel(plan: string): string {
    return PLAN_LABEL[plan] ?? plan;
}

export function formatMoney(amountInCents: number, currency = 'brl'): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency.toUpperCase() })
        .format(amountInCents / 100);
}

function formatDate(date: Date): string {
    return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'long', year: 'numeric' });
}

function formatDateTime(date: Date): string {
    return date.toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function firstName(name: string): string {
    return name.trim().split(/\s+/)[0] || 'Olá';
}

// --- Building blocks -------------------------------------------------------

interface Row {
    label: string;
    value: string;
}

interface LayoutArgs {
    preheader: string; // inbox preview line
    tone?: 'default' | 'danger';
    title: string;
    paragraphs: string[]; // plain text; escaped here
    rows?: Row[]; // "label: value" summary box
    cta?: { label: string; url: string };
    footnote?: string;
}

function renderHtml(a: LayoutArgs): string {
    const accent = a.tone === 'danger' ? COLOR.dangerText : COLOR.green;

    const paragraphs = a.paragraphs
        .map((p) => `<p style="margin:0 0 14px;font-family:${FONT_BODY};font-size:15px;line-height:1.65;color:${COLOR.navy};">${escapeHtml(p)}</p>`)
        .join('');

    const rows = a.rows?.length
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 22px;background:${a.tone === 'danger' ? COLOR.dangerBg : COLOR.page};border-radius:12px;">
            <tr><td style="padding:6px 18px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${a.rows.map((r, i) => `<tr>
                  <td style="padding:11px 0;font-family:${FONT_BODY};font-size:13px;color:${COLOR.muted};${i ? `border-top:1px solid ${COLOR.border};` : ''}">${escapeHtml(r.label)}</td>
                  <td align="right" style="padding:11px 0;font-family:${FONT_BODY};font-size:14px;font-weight:600;color:${COLOR.navy};${i ? `border-top:1px solid ${COLOR.border};` : ''}">${escapeHtml(r.value)}</td>
                </tr>`).join('')}
              </table>
            </td></tr>
          </table>`
        : '';

    const cta = a.cta
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px;">
            <tr><td bgcolor="${COLOR.greenDark}" style="border-radius:12px;">
              <a href="${escapeHtml(a.cta.url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT_DISPLAY};font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">${escapeHtml(a.cta.label)}</a>
            </td></tr>
          </table>`
        : '';

    const footnote = a.footnote
        ? `<p style="margin:22px 0 0;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:${COLOR.muted};">${escapeHtml(a.footnote)}</p>`
        : '';

    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(a.title)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.page};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(a.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.page};">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td style="padding:0 4px 18px;">
          <span style="font-family:${FONT_DISPLAY};font-size:24px;font-weight:800;letter-spacing:-0.3px;color:${COLOR.navy};">MestreDocs</span>
        </td></tr>
        <tr><td style="background:${COLOR.card};border:1px solid ${COLOR.border};border-top:4px solid ${accent};border-radius:14px;padding:32px 30px;">
          <h1 style="margin:0 0 16px;font-family:${FONT_DISPLAY};font-size:22px;line-height:1.3;font-weight:800;color:${COLOR.navy};">${escapeHtml(a.title)}</h1>
          ${paragraphs}
          ${rows}
          ${cta}
          ${footnote}
        </td></tr>
        <tr><td style="padding:20px 4px 0;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:${COLOR.muted};">
          MestreDocs — orçamentos, ordens de serviço e recibos em PDF.<br>
          Você recebeu este e-mail porque tem uma conta no MestreDocs. É uma mensagem automática sobre a sua conta.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function renderText(a: LayoutArgs): string {
    const lines: string[] = [a.title, '', ...a.paragraphs.flatMap((p) => [p, ''])];
    if (a.rows?.length) {
        lines.push(...a.rows.map((r) => `${r.label}: ${r.value}`), '');
    }
    if (a.cta) lines.push(`${a.cta.label}: ${a.cta.url}`, '');
    if (a.footnote) lines.push(a.footnote, '');
    lines.push('MestreDocs — orçamentos, ordens de serviço e recibos em PDF.');
    return lines.join('\n');
}

function build(subject: string, layout: LayoutArgs): EmailContent {
    return { subject, html: renderHtml(layout), text: renderText(layout) };
}

// --- Templates -------------------------------------------------------------

// Cadastro: sent once, when the account is created (password or Google).
// With `verifyUrl` (password sign-up) the button confirms the e-mail address;
// Google accounts are already confirmed and get the shortcut to the app.
export function welcomeEmail(a: { name: string; appUrl: string; verifyUrl?: string }): EmailContent {
    const paragraphs = [
        'Com o MestreDocs você gera orçamento, ordem de serviço e recibo em PDF em 4 passos: cliente, tipo de documento, serviços e PDF.',
        'Antes do primeiro documento, vale preencher os dados da sua empresa no perfil — nome, CPF/CNPJ, telefone e endereço saem no cabeçalho de todo PDF.',
    ];
    if (a.verifyUrl) {
        paragraphs.unshift('Falta só confirmar que este e-mail é seu. A confirmação é necessária para assinar um plano.');
    }
    return build('Bem-vindo ao MestreDocs', {
        preheader: a.verifyUrl
            ? 'Confirme seu e-mail para concluir o cadastro.'
            : 'Sua conta está pronta. Gere seu primeiro documento em 4 passos.',
        title: `${firstName(a.name)}, sua conta está pronta`,
        paragraphs,
        rows: [
            { label: 'Plano', value: 'Gratuito' },
            { label: 'Limite', value: PLAN_DOCS.FREE },
            { label: 'PDF', value: "Com marca d'água" },
        ],
        cta: a.verifyUrl
            ? { label: 'Confirmar meu e-mail', url: a.verifyUrl }
            : { label: 'Gerar meu primeiro documento', url: `${a.appUrl}/app/gerador` },
        footnote: a.verifyUrl
            ? 'O link de confirmação vale por 7 dias. Se você não criou esta conta, ignore este e-mail. O recibo gerado pelo MestreDocs não substitui nota fiscal.'
            : 'O recibo gerado pelo MestreDocs não substitui nota fiscal.',
    });
}

// Esqueci a senha: single-use link, valid for 1 hour.
export function passwordResetEmail(a: { name: string; resetUrl: string }): EmailContent {
    return build('Redefinir sua senha do MestreDocs', {
        preheader: 'Use o link para criar uma nova senha. Ele vale por 1 hora.',
        title: 'Redefinir sua senha',
        paragraphs: [
            `${firstName(a.name)}, recebemos um pedido para redefinir a senha da sua conta no MestreDocs.`,
            'Clique no botão para criar uma nova senha. O link vale por 1 hora e só pode ser usado uma vez.',
        ],
        cta: { label: 'Criar nova senha', url: a.resetUrl },
        footnote: 'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
    });
}

// Senha alterada: after a change (logged in) or a reset by e-mail.
export function passwordChangedEmail(a: { name: string; appUrl: string; changedAt: Date }): EmailContent {
    return build('Sua senha do MestreDocs foi alterada', {
        preheader: 'Se não foi você, redefina a senha agora.',
        tone: 'danger',
        title: 'Sua senha foi alterada',
        paragraphs: [
            `${firstName(a.name)}, a senha da sua conta no MestreDocs acabou de ser alterada, e as sessões abertas em outros aparelhos foram encerradas.`,
            'Se foi você, não precisa fazer nada. Se não foi, redefina a senha agora pelo link abaixo.',
        ],
        rows: [{ label: 'Alterada em', value: formatDateTime(a.changedAt) }],
        cta: { label: 'Redefinir minha senha', url: `${a.appUrl}/esqueci-senha` },
    });
}

// Conta excluída: the last e-mail, sent after the data is gone.
export function accountDeletedEmail(a: { name: string; appUrl: string }): EmailContent {
    return build('Sua conta do MestreDocs foi excluída', {
        preheader: 'Seus dados foram apagados.',
        title: 'Sua conta foi excluída',
        paragraphs: [
            `${firstName(a.name)}, a sua conta no MestreDocs foi excluída a seu pedido. Apagamos seus dados, clientes, serviços e documentos, e a assinatura, se havia uma, foi cancelada sem novas cobranças.`,
            'Se quiser voltar, é só criar uma conta nova quando precisar.',
        ],
        cta: { label: 'Ir para o MestreDocs', url: a.appUrl },
        footnote: 'As faturas já pagas continuam registradas no processador de pagamentos (Stripe), por obrigação fiscal.',
    });
}

// Compra: checkout concluded and the first charge was approved.
export function purchaseConfirmedEmail(a: {
    name: string;
    plan: string;
    billingCycle: string | null;
    amount: string | null; // formatted
    nextRenewal: Date | null;
    appUrl: string;
}): EmailContent {
    const rows: Row[] = [{ label: 'Plano', value: planLabel(a.plan) }];
    if (a.billingCycle) rows.push({ label: 'Cobrança', value: CYCLE_LABEL[a.billingCycle] ?? a.billingCycle });
    if (a.amount) rows.push({ label: 'Valor pago', value: a.amount });
    rows.push({ label: 'Limite', value: PLAN_DOCS[a.plan] ?? '—' });
    if (a.nextRenewal) rows.push({ label: 'Próxima renovação', value: formatDate(a.nextRenewal) });

    return build(`Assinatura confirmada: plano ${planLabel(a.plan)}`, {
        preheader: `Pagamento aprovado. Seu plano ${planLabel(a.plan)} já está ativo.`,
        title: 'Pagamento aprovado, assinatura ativa',
        paragraphs: [
            `${firstName(a.name)}, recebemos o seu pagamento e o plano ${planLabel(a.plan)} já está ativo na sua conta.`,
            "Seus PDFs agora saem sem marca d'água, e você pode enviar a logo da sua empresa no perfil.",
        ],
        rows,
        cta: { label: 'Abrir o MestreDocs', url: `${a.appUrl}/app` },
        footnote: 'A assinatura renova automaticamente. Você pode trocar de plano ou cancelar a qualquer momento em Assinatura, dentro da sua conta.',
    });
}

// Pagamento realizado: a renewal (or plan change) charge succeeded.
export function paymentReceivedEmail(a: {
    name: string;
    plan: string;
    amount: string; // formatted
    paidAt: Date;
    nextRenewal: Date | null;
    invoiceUrl: string | null;
    appUrl: string;
}): EmailContent {
    const rows: Row[] = [
        { label: 'Valor', value: a.amount },
        { label: 'Data do pagamento', value: formatDate(a.paidAt) },
        { label: 'Plano', value: planLabel(a.plan) },
    ];
    if (a.nextRenewal) rows.push({ label: 'Próxima renovação', value: formatDate(a.nextRenewal) });

    return build(`Pagamento recebido: ${a.amount}`, {
        preheader: `Recebemos ${a.amount} da sua assinatura do MestreDocs.`,
        title: 'Recebemos o seu pagamento',
        paragraphs: [
            `${firstName(a.name)}, o pagamento da sua assinatura foi aprovado e o seu plano segue ativo. O limite mensal de documentos foi renovado.`,
        ],
        rows,
        cta: a.invoiceUrl
            ? { label: 'Ver comprovante', url: a.invoiceUrl }
            : { label: 'Ver minha assinatura', url: `${a.appUrl}/app/assinatura` },
    });
}

// Falha de pagamento: Stripe could not charge the card.
export function paymentFailedEmail(a: {
    name: string;
    amount: string | null; // formatted
    nextAttempt: Date | null;
    appUrl: string;
}): EmailContent {
    const rows: Row[] = [];
    if (a.amount) rows.push({ label: 'Valor', value: a.amount });
    rows.push({
        label: 'Nova tentativa',
        value: a.nextAttempt ? formatDate(a.nextAttempt) : 'Não haverá nova tentativa automática',
    });

    return build('Não conseguimos cobrar sua assinatura do MestreDocs', {
        preheader: 'Atualize a forma de pagamento para não perder o acesso ao seu plano.',
        tone: 'danger',
        title: 'Não conseguimos cobrar sua assinatura',
        paragraphs: [
            `${firstName(a.name)}, a cobrança da sua assinatura do MestreDocs não foi aprovada. Isso costuma acontecer por cartão vencido, limite insuficiente ou bloqueio do banco.`,
            'Para não perder o acesso ao seu plano, atualize a forma de pagamento.',
        ],
        rows,
        cta: { label: 'Atualizar forma de pagamento', url: `${a.appUrl}/app/assinatura` },
        footnote: 'Se você já resolveu, pode ignorar este e-mail.',
    });
}

// Plano atualizado. `kind`:
//  - 'changed'   → the new plan is already in effect
//  - 'scheduled' → the change (downgrade/cancellation) happens at `effectiveAt`
export function planChangedEmail(a: {
    name: string;
    fromPlan: string;
    toPlan: string;
    kind: 'changed' | 'scheduled';
    effectiveAt: Date | null;
    appUrl: string;
}): EmailContent {
    const from = planLabel(a.fromPlan);
    const to = planLabel(a.toPlan);
    const rows: Row[] = [
        { label: 'Plano anterior', value: from },
        { label: a.kind === 'scheduled' ? 'Novo plano (agendado)' : 'Novo plano', value: to },
        { label: 'Limite do novo plano', value: PLAN_DOCS[a.toPlan] ?? '—' },
    ];

    if (a.kind === 'scheduled') {
        if (a.effectiveAt) rows.push({ label: 'Vale a partir de', value: formatDate(a.effectiveAt) });
        const until = a.effectiveAt ? ` até ${formatDate(a.effectiveAt)}` : ' até o fim do período já pago';
        return build(`Mudança de plano agendada: ${to}`, {
            preheader: `Você continua no plano ${from}${until}.`,
            title: 'Mudança de plano agendada',
            paragraphs: [
                `${firstName(a.name)}, registramos a sua mudança para o plano ${to}.`,
                `Nada muda agora: você continua com o plano ${from}${until}. Depois disso a conta passa para o plano ${to}.`,
            ],
            rows,
            cta: { label: 'Ver minha assinatura', url: `${a.appUrl}/app/assinatura` },
            footnote: 'Mudou de ideia? Você pode desfazer a mudança em Assinatura antes dessa data.',
        });
    }

    const toFree = a.toPlan === 'FREE';
    return build(`Seu plano agora é ${to}`, {
        preheader: `Sua conta do MestreDocs passou do plano ${from} para o ${to}.`,
        title: `Seu plano agora é ${to}`,
        paragraphs: [
            `${firstName(a.name)}, a sua conta passou do plano ${from} para o plano ${to}.`,
            toFree
                ? "No plano Gratuito o PDF volta a sair com marca d'água e sem logo. Seus clientes, serviços e documentos já gerados continuam na conta."
                : 'O novo limite de documentos já está valendo.',
        ],
        rows,
        cta: toFree
            ? { label: 'Ver planos', url: `${a.appUrl}/app/assinatura` }
            : { label: 'Abrir o MestreDocs', url: `${a.appUrl}/app` },
    });
}

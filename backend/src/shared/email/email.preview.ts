import { FastifyInstance } from 'fastify';
import { env } from '../../config/env.ts';
import {
    EmailContent,
    welcomeEmail,
    purchaseConfirmedEmail,
    paymentReceivedEmail,
    paymentFailedEmail,
    planChangedEmail,
    passwordResetEmail,
    passwordChangedEmail,
    accountDeletedEmail,
} from './email.templates.ts';

// Renders each transactional e-mail with sample data, so the design can be
// reviewed in a browser without triggering the real events. Registered only
// outside production (see app.ts).

const appUrl = env.FRONTEND_URL;
const name = 'Marina Costa';
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

const previews: Record<string, { label: string; build: () => EmailContent }> = {
    'cadastro': {
        label: 'Cadastro com senha (boas-vindas + confirmar e-mail)',
        build: () => welcomeEmail({ name, appUrl, verifyUrl: `${appUrl}/confirmar-email?token=exemplo` }),
    },
    'cadastro-google': { label: 'Cadastro com Google (boas-vindas)', build: () => welcomeEmail({ name, appUrl }) },
    'redefinir-senha': {
        label: 'Esqueci a senha (link para redefinir)',
        build: () => passwordResetEmail({ name, resetUrl: `${appUrl}/redefinir-senha?token=exemplo` }),
    },
    'senha-alterada': { label: 'Senha alterada', build: () => passwordChangedEmail({ name, appUrl, changedAt: new Date() }) },
    'conta-excluida': { label: 'Conta excluída', build: () => accountDeletedEmail({ name, appUrl }) },
    'compra': {
        label: 'Compra / assinatura confirmada',
        build: () => purchaseConfirmedEmail({ name, plan: 'PROFISSIONAL', billingCycle: 'monthly', amount: 'R$ 29,90', nextRenewal: inDays(30), appUrl }),
    },
    'pagamento-recebido': {
        label: 'Pagamento realizado (renovação)',
        build: () => paymentReceivedEmail({ name, plan: 'PROFISSIONAL', amount: 'R$ 29,90', paidAt: new Date(), nextRenewal: inDays(30), invoiceUrl: null, appUrl }),
    },
    'pagamento-falhou': {
        label: 'Falha de pagamento',
        build: () => paymentFailedEmail({ name, amount: 'R$ 29,90', nextAttempt: inDays(3), appUrl }),
    },
    'plano-atualizado': {
        label: 'Plano atualizado (upgrade)',
        build: () => planChangedEmail({ name, fromPlan: 'PROFISSIONAL', toPlan: 'EMPRESARIAL', kind: 'changed', effectiveAt: null, appUrl }),
    },
    'plano-agendado': {
        label: 'Mudança de plano agendada (downgrade/cancelamento)',
        build: () => planChangedEmail({ name, fromPlan: 'PROFISSIONAL', toPlan: 'FREE', kind: 'scheduled', effectiveAt: inDays(12), appUrl }),
    },
    'plano-gratuito': {
        label: 'Plano atualizado (voltou ao Gratuito)',
        build: () => planChangedEmail({ name, fromPlan: 'PROFISSIONAL', toPlan: 'FREE', kind: 'changed', effectiveAt: null, appUrl }),
    },
};

export async function emailPreviewRoutes(app: FastifyInstance) {
    // The API's default CSP (helmet) blocks inline styles; these pages are
    // nothing but inline styles, so it is relaxed for this dev-only prefix.
    const html = (reply: any, body: string) =>
        reply
            .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data: https:")
            .type('text/html; charset=utf-8')
            .send(body);

    app.get('/', async (_request, reply) => {
        const items = Object.entries(previews)
            .map(([slug, p]) => `<li style="margin:8px 0"><a href="/api/dev/emails/${slug}">${p.label}</a> — assunto: <em>${p.build().subject}</em></li>`)
            .join('');
        return html(reply, `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>E-mails do MestreDocs</title><body style="font-family:Arial,sans-serif;padding:32px"><h1>E-mails transacionais</h1><ul>${items}</ul></body></html>`);
    });

    app.get('/:slug', async (request, reply) => {
        const { slug } = request.params as { slug: string };
        const preview = previews[slug];
        if (!preview) return reply.status(404).send({ message: 'Preview not found' });
        return html(reply, preview.build().html);
    });
}

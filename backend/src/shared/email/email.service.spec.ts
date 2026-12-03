import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env.ts';
import { sendEmail } from './email.service.ts';

describe('sendEmail', () => {
    const original = { key: env.RESEND_API_KEY, from: env.EMAIL_FROM };
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        env.RESEND_API_KEY = 're_test';
        env.EMAIL_FROM = 'MestreDocs <nao-responda@mestredocs.com.br>';
        fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        env.RESEND_API_KEY = original.key;
        env.EMAIL_FROM = original.from;
        vi.unstubAllGlobals();
    });

    const message = { to: 'a@exemplo.com', subject: 'Oi', html: '<p>Oi</p>', text: 'Oi' };

    it('envia a chave de idempotência no header Idempotency-Key', async () => {
        expect(await sendEmail({ ...message, idempotencyKey: 'purchase:cs_1' })).toBe(true);

        const init = fetchMock.mock.calls[0][1];
        expect(init.headers['Idempotency-Key']).toBe('purchase:cs_1');
        expect(JSON.parse(init.body)).not.toHaveProperty('idempotencyKey');
    });

    it('sem chave, não manda o header', async () => {
        await sendEmail(message);

        expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
    });
});

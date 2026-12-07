import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../config/env.ts';
import { verifyTurnstile } from './turnstile.middleware.ts';

const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });

describe('verifyTurnstile', () => {
    const original = env.TURNSTILE_SECRET_KEY;
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        env.TURNSTILE_SECRET_KEY = 'secret_test';
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        env.TURNSTILE_SECRET_KEY = original;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('sem chave secreta configurada, libera sem consultar a Cloudflare', async () => {
        env.TURNSTILE_SECRET_KEY = undefined;
        expect(await verifyTurnstile(undefined)).toBe('ok');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sem token, recusa sem consultar a Cloudflare', async () => {
        expect(await verifyTurnstile(undefined)).toBe('invalid');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('token válido: envia segredo, token e IP', async () => {
        fetchMock.mockResolvedValue(reply({ success: true }));

        expect(await verifyTurnstile('tok', '1.2.3.4')).toBe('ok');

        const form = fetchMock.mock.calls[0][1].body as URLSearchParams;
        expect(form.get('secret')).toBe('secret_test');
        expect(form.get('response')).toBe('tok');
        expect(form.get('remoteip')).toBe('1.2.3.4');
    });

    it('token recusado pela Cloudflare: inválido', async () => {
        fetchMock.mockResolvedValue(reply({ success: false, 'error-codes': ['invalid-input-response'] }));
        expect(await verifyTurnstile('tok')).toBe('invalid');
    });

    it('chave secreta errada é erro nosso, não robô: indisponível', async () => {
        fetchMock.mockResolvedValue(reply({ success: false, 'error-codes': ['invalid-input-secret'] }));
        expect(await verifyTurnstile('tok')).toBe('unavailable');
    });

    it('Cloudflare fora do ar ou lenta: indisponível', async () => {
        fetchMock.mockRejectedValueOnce(new Error('timeout'));
        expect(await verifyTurnstile('tok')).toBe('unavailable');
        fetchMock.mockResolvedValueOnce(reply({}, 500));
        expect(await verifyTurnstile('tok')).toBe('unavailable');
    });
});

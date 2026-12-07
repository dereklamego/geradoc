import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { api } from '@/lib/api';

// Minimal typing of the part of Cloudflare Turnstile we use.
interface Turnstile {
    render: (
        container: HTMLElement,
        options: {
            sitekey: string;
            callback: (token: string) => void;
            'expired-callback'?: () => void;
            'error-callback'?: () => void;
            language?: string;
            theme?: 'light' | 'dark' | 'auto';
            size?: 'normal' | 'flexible' | 'compact';
        },
    ) => string;
    reset: (widgetId: string) => void;
    remove: (widgetId: string) => void;
}

declare global {
    interface Window {
        turnstile?: Turnstile;
    }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | null = null;

// Loads the Turnstile script once per page.
function loadTurnstileScript(): Promise<void> {
    if (window.turnstile) return Promise.resolve();
    if (!scriptPromise) {
        scriptPromise = new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = SCRIPT_SRC;
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => {
                scriptPromise = null;
                reject(new Error('Falha ao carregar a verificação anti-robô'));
            };
            document.head.appendChild(script);
        });
    }
    return scriptPromise;
}

export interface TurnstileHandle {
    // A token is good for one check only: call after every submit attempt.
    reset: () => void;
}

interface Props {
    // The current token, or null while there is none (not solved yet, expired).
    onToken: (token: string | null) => void;
    // Whether the backend asks for the check at all (false: no site key).
    onEnabledChange?: (enabled: boolean) => void;
}

// Cloudflare Turnstile anti-bot check. Usually invisible-ish: a checkbox that
// ticks itself; only suspicious visitors get an interactive challenge. Renders
// nothing when Turnstile isn't configured on the backend.
export const TurnstileWidget = forwardRef<TurnstileHandle, Props>(function TurnstileWidget(
    { onToken, onEnabledChange },
    ref,
) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetId = useRef<string | null>(null);
    const [siteKey, setSiteKey] = useState<string | null>(null);
    const callbacks = useRef({ onToken, onEnabledChange });
    callbacks.current = { onToken, onEnabledChange };

    useImperativeHandle(ref, () => ({
        reset: () => {
            if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
            callbacks.current.onToken(null);
        },
    }));

    useEffect(() => {
        let cancelled = false;
        api.auth
            .config()
            .then((config) => {
                if (cancelled) return;
                setSiteKey(config.turnstileSiteKey);
                callbacks.current.onEnabledChange?.(!!config.turnstileSiteKey);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!siteKey) return;
        let cancelled = false;

        loadTurnstileScript()
            .then(() => {
                if (cancelled || !window.turnstile || !containerRef.current) return;
                widgetId.current = window.turnstile.render(containerRef.current, {
                    sitekey: siteKey,
                    language: 'pt-br',
                    theme: 'light',
                    size: 'flexible',
                    callback: (token) => callbacks.current.onToken(token),
                    'expired-callback': () => callbacks.current.onToken(null),
                    'error-callback': () => callbacks.current.onToken(null),
                });
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
            if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
            widgetId.current = null;
        };
    }, [siteKey]);

    if (!siteKey) return null;
    return <div ref={containerRef} className="w-full min-h-[65px]" />;
});

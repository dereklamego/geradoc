import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthActions } from '@/store/useAppStore';

// Minimal typing of the part of Google Identity Services we use.
interface GoogleAccountsId {
    initialize: (options: {
        client_id: string;
        callback: (response: { credential?: string }) => void;
        ux_mode?: 'popup' | 'redirect';
    }) => void;
    renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
}

declare global {
    interface Window {
        google?: { accounts: { id: GoogleAccountsId } };
    }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let gisPromise: Promise<void> | null = null;

// Loads the Google Identity Services script once per page.
function loadGoogleScript(): Promise<void> {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (!gisPromise) {
        gisPromise = new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = GIS_SRC;
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => {
                gisPromise = null;
                reject(new Error('Falha ao carregar o Google'));
            };
            document.head.appendChild(script);
        });
    }
    return gisPromise;
}

interface Props {
    // Where to go after a successful sign-in.
    redirectTo: string;
    // Button caption: "Fazer login com o Google" vs "Inscrever-se com o Google".
    mode: 'signin' | 'signup';
}

// "Entrar com Google" button (rendered by Google itself, as its branding rules
// require) plus the "ou" divider above it. Renders nothing when Google sign-in
// isn't configured on the backend (no GOOGLE_CLIENT_ID).
export function GoogleSignInButton({ redirectTo, mode }: Props) {
    const { loginWithGoogle } = useAuthActions();
    const navigate = useNavigate();
    const buttonRef = useRef<HTMLDivElement>(null);
    const [clientId, setClientId] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        api.auth
            .config()
            .then((config) => {
                if (!cancelled) setClientId(config.googleClientId);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!clientId) return;
        let cancelled = false;

        loadGoogleScript()
            .then(() => {
                const google = window.google?.accounts.id;
                if (cancelled || !google || !buttonRef.current) return;

                google.initialize({
                    client_id: clientId,
                    ux_mode: 'popup',
                    callback: async ({ credential }) => {
                        if (!credential) return;
                        try {
                            await loginWithGoogle(credential);
                            toast.success('Bem-vindo ao MestreDocs!');
                            navigate(redirectTo, { replace: true });
                        } catch (error) {
                            toast.error((error as Error).message || 'Não foi possível entrar com o Google.');
                        }
                    },
                });
                google.renderButton(buttonRef.current, {
                    type: 'standard',
                    theme: 'outline',
                    size: 'large',
                    shape: 'pill',
                    text: mode === 'signup' ? 'signup_with' : 'signin_with',
                    logo_alignment: 'center',
                    locale: 'pt-BR',
                    width: Math.min(400, Math.max(200, buttonRef.current.offsetWidth)),
                });
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, [clientId, mode, redirectTo, navigate, loginWithGoogle]);

    if (!clientId) return null;

    return (
        <div className="w-full space-y-4">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                ou
                <span className="h-px flex-1 bg-border" />
            </div>
            <div ref={buttonRef} className="flex w-full justify-center min-h-[40px]" />
        </div>
    );
}

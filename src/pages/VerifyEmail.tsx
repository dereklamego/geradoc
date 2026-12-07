import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AuthCard } from '@/components/auth/AuthCard';
import { api } from '@/lib/api';
import { useAuthActions, useIsAuthenticated } from '@/store/useAppStore';

type State = 'checking' | 'done' | 'invalid' | 'error';

// Opened from the link in the welcome e-mail. Works without being logged in.
const VerifyEmail = () => {
    const [params] = useSearchParams();
    const token = params.get('token') ?? '';
    const [state, setState] = useState<State>(token ? 'checking' : 'invalid');
    const isAuthenticated = useIsAuthenticated();
    const { fetchMe } = useAuthActions();
    const started = useRef(false);

    useEffect(() => {
        // The link is single-use: never send it twice (StrictMode runs effects twice).
        if (!token || started.current) return;
        started.current = true;
        api.auth.verifyEmail(token)
            .then(async () => {
                setState('done');
                if (isAuthenticated) await fetchMe();
            })
            .catch((err) => {
                const code = (err as { body?: { code?: string } }).body?.code;
                setState(code === 'INVALID_TOKEN' ? 'invalid' : 'error');
            });
    }, [token, isAuthenticated, fetchMe]);

    const next = isAuthenticated
        ? <Button asChild className="w-full"><Link to="/app">Ir para o MestreDocs</Link></Button>
        : <Button asChild className="w-full"><Link to="/login">Entrar</Link></Button>;

    if (state === 'checking') {
        return (
            <AuthCard title="Confirmando seu e-mail...">
                <CardContent className="flex justify-center py-6">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                </CardContent>
            </AuthCard>
        );
    }

    if (state === 'done') {
        return (
            <AuthCard title="E-mail confirmado">
                <CardContent className="text-sm text-muted-foreground">
                    Tudo certo. Agora você pode assinar um plano quando quiser.
                </CardContent>
                <CardFooter>{next}</CardFooter>
            </AuthCard>
        );
    }

    return (
        <AuthCard title={state === 'invalid' ? 'Link inválido' : 'Não foi possível confirmar'}>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
                {state === 'invalid' ? (
                    <>
                        <p>Este link é inválido, já foi usado ou expirou.</p>
                        <p>Se o seu e-mail já foi confirmado, não precisa fazer nada. Se não, use "Esqueceu a senha?" no login: redefinir a senha pelo e-mail também confirma o endereço.</p>
                    </>
                ) : (
                    <p>Tivemos um problema para confirmar agora. Tente abrir o link de novo em alguns minutos.</p>
                )}
            </CardContent>
            <CardFooter>{next}</CardFooter>
        </AuthCard>
    );
};

export default VerifyEmail;

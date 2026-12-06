import React, { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthActions, useIsAuthLoading } from '@/store/useAppStore';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useState } from 'react';
import { toast } from 'sonner';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { TurnstileWidget, TurnstileHandle } from '@/components/auth/TurnstileWidget';
import logoMark from '@/assets/logo-mark.svg';

const Register = () => {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [acceptTerms, setAcceptTerms] = useState(false);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [captchaEnabled, setCaptchaEnabled] = useState(false);
    const turnstile = useRef<TurnstileHandle>(null);
    const { register } = useAuthActions();
    const isLoading = useIsAuthLoading();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!acceptTerms) {
            toast.error('Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.');
            return;
        }
        if (captchaEnabled && !captchaToken) {
            toast.error('Aguarde a verificação anti-robô terminar.');
            return;
        }
        try {
            await register(name, email, password, captchaToken ?? undefined);
            toast.success('Conta criada! Enviamos um link para confirmar seu e-mail.');
            navigate('/app');
        } catch (error) {
            // The token was spent on this attempt: get a fresh one for the next.
            turnstile.current?.reset();
            toast.error((error as Error).message || 'Erro ao criar conta. Tente novamente.');
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-muted/60 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <img src={logoMark} alt="MestreDocs" className="mx-auto mb-2 h-16 w-16 rounded-2xl" />
                    <CardTitle className="text-2xl font-bold text-center text-primary">Crie sua conta</CardTitle>
                    <CardDescription className="text-center">
                        Comece a gerar seus documentos de forma profissional
                    </CardDescription>
                </CardHeader>
                <form onSubmit={handleSubmit}>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">Nome Completo</Label>
                            <Input
                                id="name"
                                placeholder="Seu nome"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                autoComplete="name"
                                maxLength={100}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email">E-mail</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="exemplo@email.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                                maxLength={254}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Senha</Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="Mínimo 6 caracteres"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="new-password"
                                minLength={6}
                                maxLength={128}
                                required
                            />
                        </div>
                        <div className="flex items-start gap-2">
                            <Checkbox
                                id="acceptTerms"
                                checked={acceptTerms}
                                onCheckedChange={(v) => setAcceptTerms(v === true)}
                                className="mt-0.5"
                            />
                            <Label htmlFor="acceptTerms" className="text-sm font-normal leading-snug text-muted-foreground">
                                Li e aceito os{' '}
                                <Link to="/termos" target="_blank" className="font-medium text-foreground underline">Termos de Uso</Link>
                                {' '}e a{' '}
                                <Link to="/privacidade" target="_blank" className="font-medium text-foreground underline">Política de Privacidade</Link>.
                            </Label>
                        </div>
                        <TurnstileWidget ref={turnstile} onToken={setCaptchaToken} onEnabledChange={setCaptchaEnabled} />
                    </CardContent>
                    <CardFooter className="flex flex-col space-y-4">
                        <Button className="w-full" type="submit" disabled={isLoading || !acceptTerms || (captchaEnabled && !captchaToken)}>
                            {isLoading ? 'Criando conta...' : 'Cadastrar'}
                        </Button>
                        <GoogleSignInButton mode="signup" redirectTo="/app" />
                        <div className="text-center text-sm text-muted-foreground font-normal">
                            Já tem uma conta?{' '}
                            <Button
                                variant="link"
                                className="px-0 font-semibold"
                                type="button"
                                onClick={() => navigate('/login')}
                            >
                                Entrar
                            </Button>
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </div>
    );
};

export default Register;

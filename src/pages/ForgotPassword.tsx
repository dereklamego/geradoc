import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AuthCard } from '@/components/auth/AuthCard';
import { api } from '@/lib/api';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.auth.forgotPassword(email);
            setSent(true);
        } catch (err) {
            toast.error((err as Error).message || 'Não foi possível enviar agora. Tente novamente.');
        } finally {
            setLoading(false);
        }
    };

    if (sent) {
        return (
            <AuthCard title="Verifique seu e-mail">
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                    <p>
                        Se existir uma conta com <strong className="text-foreground">{email}</strong>, enviamos um link
                        para criar uma nova senha. O link vale por 1 hora.
                    </p>
                    <p>Não chegou? Confira a caixa de spam.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild className="w-full"><Link to="/login">Voltar para o login</Link></Button>
                </CardFooter>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Esqueceu a senha?" description="Informe seu e-mail e enviaremos um link para criar uma nova senha.">
            <form onSubmit={handleSubmit}>
                <CardContent className="space-y-2">
                    <Label htmlFor="email">E-mail</Label>
                    <Input
                        id="email"
                        type="email"
                        placeholder="exemplo@email.com"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={254}
                        required
                    />
                </CardContent>
                <CardFooter className="flex flex-col space-y-4">
                    <Button className="w-full" type="submit" disabled={loading}>
                        {loading ? 'Enviando...' : 'Enviar link'}
                    </Button>
                    <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">Voltar para o login</Link>
                </CardFooter>
            </form>
        </AuthCard>
    );
};

export default ForgotPassword;

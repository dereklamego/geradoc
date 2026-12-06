import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AuthCard } from '@/components/auth/AuthCard';
import { api } from '@/lib/api';
import { useAuthActions } from '@/store/useAppStore';

const ResetPassword = () => {
    const [params] = useSearchParams();
    const token = params.get('token') ?? '';
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [loading, setLoading] = useState(false);
    const [invalid, setInvalid] = useState(!token);
    const { logout } = useAuthActions();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirm) {
            toast.error('As senhas não são iguais.');
            return;
        }
        setLoading(true);
        try {
            await api.auth.resetPassword(token, password);
            // Every session was ended, this browser's included.
            await logout();
            toast.success('Senha alterada. Entre com a nova senha.');
            navigate('/login', { replace: true });
        } catch (err) {
            const code = (err as { body?: { code?: string } }).body?.code;
            if (code === 'INVALID_TOKEN') setInvalid(true);
            else toast.error((err as Error).message || 'Não foi possível alterar a senha.');
        } finally {
            setLoading(false);
        }
    };

    if (invalid) {
        return (
            <AuthCard title="Link inválido">
                <CardContent className="text-sm text-muted-foreground">
                    Este link é inválido, já foi usado ou expirou (ele vale por 1 hora). Peça um novo.
                </CardContent>
                <CardFooter>
                    <Button asChild className="w-full"><Link to="/esqueci-senha">Pedir um novo link</Link></Button>
                </CardFooter>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Criar nova senha" description="Ao trocar a senha, você sai de todos os aparelhos.">
            <form onSubmit={handleSubmit}>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="password">Nova senha</Label>
                        <Input
                            id="password"
                            type="password"
                            placeholder="Mínimo 6 caracteres"
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            minLength={6}
                            maxLength={128}
                            required
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="confirm">Repita a nova senha</Label>
                        <Input
                            id="confirm"
                            type="password"
                            autoComplete="new-password"
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
                            minLength={6}
                            maxLength={128}
                            required
                        />
                    </div>
                </CardContent>
                <CardFooter>
                    <Button className="w-full" type="submit" disabled={loading}>
                        {loading ? 'Salvando...' : 'Salvar nova senha'}
                    </Button>
                </CardFooter>
            </form>
        </AuthCard>
    );
};

export default ResetPassword;

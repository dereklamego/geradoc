import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { api } from '@/lib/api';
import { useAuthActions, useUser } from '@/store/useAppStore';

const errorMessage = (err: unknown, fallback: string) => (err as Error)?.message || fallback;

function ChangePasswordCard() {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (next !== confirm) {
            toast.error('As senhas novas não são iguais.');
            return;
        }
        setLoading(true);
        try {
            await api.auth.changePassword(current, next);
            setCurrent('');
            setNext('');
            setConfirm('');
            toast.success('Senha alterada. Você saiu dos outros aparelhos.');
        } catch (err) {
            toast.error(errorMessage(err, 'Não foi possível alterar a senha.'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Card className="border-none shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg">Senha</CardTitle>
                <CardDescription>Ao trocar a senha, as sessões abertas em outros aparelhos são encerradas.</CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit}>
                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="currentPassword">Senha atual</Label>
                        <Input id="currentPassword" type="password" autoComplete="current-password" maxLength={128}
                            value={current} onChange={(e) => setCurrent(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="newPassword">Nova senha</Label>
                        <Input id="newPassword" type="password" autoComplete="new-password" placeholder="Mínimo 6 caracteres"
                            minLength={6} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="confirmPassword">Repita a nova senha</Label>
                        <Input id="confirmPassword" type="password" autoComplete="new-password"
                            minLength={6} maxLength={128} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
                    </div>
                </CardContent>
                <CardFooter>
                    <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Alterar senha'}</Button>
                </CardFooter>
            </form>
        </Card>
    );
}

function SessionsCard() {
    const { logout } = useAuthActions();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    const signOutEverywhere = async () => {
        setLoading(true);
        try {
            await api.auth.logoutAll();
            await logout();
            toast.success('Você saiu de todos os aparelhos.');
            navigate('/login', { replace: true });
        } catch (err) {
            toast.error(errorMessage(err, 'Não foi possível encerrar as sessões.'));
            setLoading(false);
        }
    };

    return (
        <Card className="border-none shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg">Sessões</CardTitle>
                <CardDescription>
                    Esqueceu a conta aberta em outro computador ou perdeu o celular? Saia de todos os aparelhos, este incluído.
                </CardDescription>
            </CardHeader>
            <CardFooter>
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="outline" disabled={loading}>Sair de todos os aparelhos</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Sair de todos os aparelhos?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Todas as sessões serão encerradas, inclusive esta. Para voltar, entre de novo com seu e-mail e senha.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={signOutEverywhere}>Sair de todos</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </CardFooter>
        </Card>
    );
}

function DeleteAccountCard({ hasPassword }: { hasPassword: boolean }) {
    const { logout } = useAuthActions();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [secret, setSecret] = useState('');
    const [loading, setLoading] = useState(false);

    const deleteAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.auth.deleteAccount(hasPassword ? { password: secret } : { confirmation: secret });
            await logout();
            toast.success('Sua conta foi excluída.');
            navigate('/', { replace: true });
        } catch (err) {
            toast.error(errorMessage(err, 'Não foi possível excluir a conta.'));
            setLoading(false);
        }
    };

    return (
        <Card className="border border-red-200 shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg text-red-700">Excluir conta</CardTitle>
                <CardDescription>
                    Apaga a conta e tudo o que está nela: dados da empresa, clientes, serviços e documentos. A assinatura,
                    se houver, é cancelada na hora, sem reembolso do período já pago. Não dá para desfazer.
                </CardDescription>
            </CardHeader>
            <CardFooter>
                <AlertDialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setSecret(''); }}>
                    <AlertDialogTrigger asChild>
                        <Button variant="destructive">Excluir minha conta</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <form onSubmit={deleteAccount} className="space-y-4">
                            <AlertDialogHeader>
                                <AlertDialogTitle>Excluir a conta definitivamente?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Todos os seus dados serão apagados e a assinatura, se houver, será cancelada. Esta ação não pode ser desfeita.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <div className="space-y-2">
                                <Label htmlFor="deleteSecret">
                                    {hasPassword ? 'Digite sua senha para confirmar' : 'Digite EXCLUIR para confirmar'}
                                </Label>
                                <Input
                                    id="deleteSecret"
                                    type={hasPassword ? 'password' : 'text'}
                                    autoComplete={hasPassword ? 'current-password' : 'off'}
                                    maxLength={128}
                                    value={secret}
                                    onChange={(e) => setSecret(e.target.value)}
                                    required
                                />
                            </div>
                            <AlertDialogFooter>
                                <AlertDialogCancel type="button" disabled={loading}>Cancelar</AlertDialogCancel>
                                <Button type="submit" variant="destructive" disabled={loading || !secret}>
                                    {loading ? 'Excluindo...' : 'Excluir conta'}
                                </Button>
                            </AlertDialogFooter>
                        </form>
                    </AlertDialogContent>
                </AlertDialog>
            </CardFooter>
        </Card>
    );
}

// "Segurança da conta" section of the profile page.
export function AccountSecurity() {
    const user = useUser();
    if (!user) return null;
    return (
        <section className="space-y-4" aria-labelledby="account-security">
            <h3 id="account-security" className="text-lg font-bold">Segurança da conta</h3>
            {user.hasPassword ? (
                <ChangePasswordCard />
            ) : (
                <Card className="border-none shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-lg">Senha</CardTitle>
                        <CardDescription>
                            Sua conta entra pelo Google e não tem senha. Para criar uma, use "Esqueceu a senha?" na tela de login.
                        </CardDescription>
                    </CardHeader>
                </Card>
            )}
            <SessionsCard />
            <DeleteAccountCard hasPassword={user.hasPassword} />
        </section>
    );
}

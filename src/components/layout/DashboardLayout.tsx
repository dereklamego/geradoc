import React from 'react';
import { SidebarProvider, SidebarTrigger, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from './AppSidebar';
import { useLocation, Outlet, Link, NavLink } from 'react-router-dom';
import { planOf } from '@/lib/plans';
import { useUser } from '@/store/useAppStore';
import { FilePlus2, Files, LayoutDashboard, MailWarning, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardLayoutProps {
    children?: React.ReactNode;
}

const TITLES: Record<string, string> = {
    '/app': 'Início',
    '/app/gerador': 'Novo documento',
    '/app/documentos': 'Documentos',
    '/app/clientes': 'Clientes',
    '/app/servicos': 'Catálogo de serviços',
    '/app/perfil': 'Perfil da empresa',
    '/app/assinatura': 'Minha assinatura',
    '/app/pagamento': 'Pagamento',
    '/app/relatorios': 'Relatórios',
};

const getTitle = (pathname: string) => {
    if (TITLES[pathname]) return TITLES[pathname];
    if (pathname.startsWith('/app/clientes/')) return 'Cliente';
    return 'MestreDocs';
};



// No celular, as quatro telas do dia a dia ficam no polegar.
const bottomNav = [
    { title: 'Início', url: '/app', icon: LayoutDashboard, end: true },
    { title: 'Novo', url: '/app/gerador', icon: FilePlus2, end: false },
    { title: 'Documentos', url: '/app/documentos', icon: Files, end: false },
    { title: 'Clientes', url: '/app/clientes', icon: Users, end: false },
];

const DashboardLayout: React.FC<DashboardLayoutProps> = () => {
    const location = useLocation();
    const user = useUser();
    const onGenerator = location.pathname === '/app/gerador';

    return (
        <SidebarProvider>
            <div className="flex min-h-screen w-full bg-background">
                <AppSidebar />
                <SidebarInset className="bg-background">
                    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 md:px-6 sticky top-0 z-10">
                        <div className="flex items-center gap-3 min-w-0">
                            <SidebarTrigger aria-label="Abrir menu" />
                            <h1 className="truncate text-xl font-extrabold tracking-tight text-foreground">
                                {getTitle(location.pathname)}
                            </h1>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                            <Link
                                to="/app/assinatura"
                                className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground transition-colors"
                            >
                                {`Plano ${planOf(user).label}`}
                            </Link>
                            {!onGenerator && (
                                <Link
                                    to="/app/gerador"
                                    className="hidden md:inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-[15px] font-bold text-primary-foreground transition-[background-color,transform] hover:bg-primary/90 active:scale-[0.98]"
                                >
                                    <FilePlus2 className="h-4 w-4" />
                                    Novo documento
                                </Link>
                            )}
                        </div>
                    </header>
                    <main className="flex-1 overflow-auto p-4 pb-28 md:p-6 lg:p-8">
                        <div className="max-w-6xl mx-auto space-y-6">
                            {user && !user.emailVerified && (
                                <div role="status" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                                    <MailWarning className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
                                    <p>
                                        <strong>Confirme seu e-mail.</strong> Enviamos um link para{' '}
                                        <strong>{user.email}</strong> quando você criou a conta. A confirmação é necessária para assinar um plano.
                                    </p>
                                </div>
                            )}
                            <Outlet />
                        </div>
                    </main>
                </SidebarInset>

                <nav
                    aria-label="Atalhos"
                    className="md:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-background pb-[env(safe-area-inset-bottom)]"
                >
                    {bottomNav.map((item) => (
                        <NavLink
                            key={item.url}
                            to={item.url}
                            end={item.end}
                            className={({ isActive }) =>
                                cn(
                                    'flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-medium transition-colors active:bg-accent',
                                    isActive ? 'text-primary' : 'text-muted-foreground',
                                )
                            }
                        >
                            <item.icon className="h-5 w-5" />
                            {item.title}
                        </NavLink>
                    ))}
                </nav>
            </div>
        </SidebarProvider>
    );
};

export default DashboardLayout;

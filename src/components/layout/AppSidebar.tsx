import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { canUseReports } from '@/lib/plans';
import { useUser, useAuthActions } from '@/store/useAppStore';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
        SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
    FilePlus2,
    Files,
    Users,
    Wrench,
    Building2,
    LayoutDashboard,
    LogOut,
    ShieldCheck,
    CreditCard,
    ChartNoAxesCombined,
} from 'lucide-react';
import logoMark from '@/assets/logo-mark.svg';

const menuItems = [
    { title: "Início", url: "/app", icon: LayoutDashboard },
    { title: "Novo documento", url: "/app/gerador", icon: FilePlus2 },
    { title: "Documentos", url: "/app/documentos", icon: Files },
    { title: "Clientes", url: "/app/clientes", icon: Users },
    { title: "Catálogo", url: "/app/servicos", icon: Wrench },
    { title: "Minha Assinatura", url: "/app/assinatura", icon: CreditCard },
    { title: 'Perfil', url: '/app/perfil', icon: Building2 },
];

const AppSidebar = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const user = useUser();
    const { logout } = useAuthActions();

    return (
        <Sidebar variant="sidebar" collapsible="icon">
            <SidebarHeader className="border-b px-4 py-4">
                <div className="flex items-center gap-2.5 transition-all group-data-[collapsible=icon]:hidden">
                    <img src={logoMark} alt="" className="h-9 w-9" />
                    <span className="text-[22px] font-extrabold tracking-tight text-foreground">MestreDocs</span>
                </div>
                <div className="flex items-center justify-center group-data-[collapsible=icon]:flex hidden">
                    <img src={logoMark} alt="MestreDocs" className="h-7 w-7 rounded-md" />
                </div>
            </SidebarHeader>
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {menuItems.map((item) => (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        onClick={() => navigate(item.url)}
                                        isActive={location.pathname === item.url}
                                        tooltip={item.title}
                                        className="h-10 text-[15px] font-medium data-[active=true]:font-bold"
                                    >
                                        <item.icon />
                                        <span>{item.title}</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}

                            {/* Fica visível em todos os planos; fora do Empresarial leva à assinatura. */}
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    onClick={() => navigate(canUseReports(user) ? '/app/relatorios' : '/app/assinatura')}
                                    isActive={location.pathname === '/app/relatorios'}
                                    tooltip="Relatórios"
                                    className="h-10 text-[15px] font-medium data-[active=true]:font-bold"
                                >
                                    <ChartNoAxesCombined />
                                    <span>Relatórios</span>
                                    {!canUseReports(user) && (
                                        <span className="ml-auto rounded bg-background px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                                            Empresarial
                                        </span>
                                    )}
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            {user?.role === 'admin' && (
                                <SidebarMenuItem>
                                    <SidebarMenuButton
                                        onClick={() => navigate('/admin')}
                                        isActive={location.pathname === '/admin'}
                                        tooltip="Admin"
                                    >
                                        <ShieldCheck />
                                        <span>Painel Administrativo</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            )}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>
            <SidebarFooter className="border-t p-4">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton onClick={logout} tooltip="Sair">
                            <LogOut />
                            <span>Sair</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                <div className="mt-4 flex items-center gap-3 px-2 group-data-[collapsible=icon]:hidden">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background font-bold">
                        {user?.name?.[0] || 'U'}
                    </div>
                    <div className="flex flex-col overflow-hidden text-sm">
                        <span className="truncate font-medium">{user?.name}</span>
                        <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                    </div>
                </div>
            </SidebarFooter>
        </Sidebar>
    );
};

export default AppSidebar;

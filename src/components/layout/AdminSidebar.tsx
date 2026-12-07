import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useUser, useAuthActions } from '../../store/useAppStore';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '../ui/sidebar';
import {
    LayoutDashboard,
    UsersRound,
    Wallet,
    ScrollText,
    LogOut,
    ShieldCheck,
    ChevronLeft
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const adminNavItems = [
    { title: 'Início', url: '/admin', icon: LayoutDashboard },
    { title: 'Gestão de Usuários', url: '/admin/users', icon: UsersRound },
    { title: 'Financeiro', url: '/admin/finance', icon: Wallet },
    { title: 'Logs do Sistema', url: '/admin/logs', icon: ScrollText },
];

const AdminSidebar = () => {
    const user = useUser();
    const { logout } = useAuthActions();
    const navigate = useNavigate();
    const location = useLocation();

    return (
        <Sidebar variant="sidebar" collapsible="icon">
            <SidebarHeader className="border-b px-4 py-4">
                <div className="flex items-center gap-2 font-bold transition-all group-data-[collapsible=icon]:hidden">
                    <ShieldCheck className="h-6 w-6 text-primary" />
                    <span className="text-xl tracking-tight">MestreDocs <span className="text-xs font-normal text-muted-foreground">Painel</span></span>
                </div>
                <div className="flex items-center justify-center font-bold group-data-[collapsible=icon]:flex hidden">
                    <ShieldCheck className="h-6 w-6 text-primary" />
                </div>
            </SidebarHeader>
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupLabel className="uppercase text-xs font-bold tracking-widest">Gerenciamento</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {adminNavItems.map((item) => (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        onClick={() => navigate(item.url)}
                                        isActive={location.pathname === item.url.split('#')[0]}
                                        tooltip={item.title}
                                        className="data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:hover:bg-primary data-[active=true]:hover:text-primary-foreground"
                                    >
                                        <item.icon className="h-4 w-4" />
                                        <span>{item.title}</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>
            <SidebarFooter className="border-t p-4">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton onClick={logout} tooltip="Sair" className="hover:text-destructive">
                            <LogOut className="h-4 w-4" />
                            <span>Sair do Admin</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
        </Sidebar>
    );
};

export default AdminSidebar;

import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { IUser } from '@/types';
import { api, type BackendUser } from '@/lib/api';
import { toPlanId } from '@/lib/plans';

// Map backend user to frontend IUser shape
function mapUser(backendUser: BackendUser): IUser {
    // O backend manda 'EMPRESARIAL'; o front usa 'empresarial'. Normaliza aqui, uma vez só.
    const plan = toPlanId(backendUser.plan).toLowerCase() as IUser['plan'];

    const profile = backendUser.companyProfile;
    return {
        id: backendUser.id,
        name: backendUser.name,
        email: backendUser.email,
        role: backendUser.role === 'ADMIN' ? 'admin' : 'user',
        plan,
        // Absent in old persisted state: treat as confirmed until /auth/me says otherwise.
        emailVerified: backendUser.emailVerified ?? true,
        hasPassword: backendUser.hasPassword ?? true,
        company_name: profile?.companyName,
        logoUrl: profile?.logoUrl ?? undefined,
        brandColor: profile?.brandColor ?? undefined,
        document: profile?.document ?? undefined,
        phone: profile?.phone ?? undefined,
        address: profile?.address ?? undefined,
        monthlyUsage: backendUser.billing?.monthlyUsage ?? 0,
        billing: backendUser.billing ?? undefined,
        subscription: backendUser.subscription ?? null,
    };
}

interface AuthState {
    user: IUser | null;
    loading: boolean;
    isAuthenticated: boolean;
}

interface AuthActions {
    login: (email: string, password: string) => Promise<void>;
    loginWithGoogle: (credential: string) => Promise<void>;
    register: (name: string, email: string, password: string, captchaToken?: string) => Promise<void>;
    logout: () => Promise<void>;
    updateProfile: (data: Partial<IUser>) => void;
    fetchMe: () => Promise<void>;
    setLoading: (loading: boolean) => void;
}

interface AppStore extends AuthState {
    actions: AuthActions;
}

export const useAppStore = create<AppStore>()(
    devtools(
        persist(
            (set, get) => ({
                user: null,
                loading: false,
                isAuthenticated: false,

                actions: {
                    setLoading: (loading) => set({ loading }, false, 'auth/setLoading'),

                    login: async (email: string, password: string) => {
                        set({ loading: true }, false, 'auth/loginRequest');
                        try {
                            // Auth token comes back as an httpOnly cookie, not in the body.
                            const { user } = await api.auth.login(email, password);
                            set({
                                user: mapUser(user),
                                isAuthenticated: true,
                                loading: false,
                            }, false, 'auth/loginSuccess');
                            // login/register devolvem um usuário resumido (sem empresa nem
                            // assinatura); /auth/me traz o retrato completo.
                            await get().actions.fetchMe();
                        } catch (error) {
                            set({ loading: false }, false, 'auth/loginFailure');
                            throw error;
                        }
                    },

                    loginWithGoogle: async (credential: string) => {
                        set({ loading: true }, false, 'auth/googleRequest');
                        try {
                            const { user } = await api.auth.google(credential);
                            set({
                                user: mapUser(user),
                                isAuthenticated: true,
                                loading: false,
                            }, false, 'auth/googleSuccess');
                            // login/register devolvem um usuário resumido (sem empresa nem
                            // assinatura); /auth/me traz o retrato completo.
                            await get().actions.fetchMe();
                        } catch (error) {
                            set({ loading: false }, false, 'auth/googleFailure');
                            throw error;
                        }
                    },

                    register: async (name: string, email: string, password: string, captchaToken?: string) => {
                        set({ loading: true }, false, 'auth/registerRequest');
                        try {
                            const { user } = await api.auth.register(name, email, password, captchaToken);
                            set({
                                user: mapUser(user),
                                isAuthenticated: true,
                                loading: false,
                            }, false, 'auth/registerSuccess');
                            // login/register devolvem um usuário resumido (sem empresa nem
                            // assinatura); /auth/me traz o retrato completo.
                            await get().actions.fetchMe();
                        } catch (error) {
                            set({ loading: false }, false, 'auth/registerFailure');
                            throw error;
                        }
                    },

                    logout: async () => {
                        // Clear the httpOnly cookie server-side; ignore network errors.
                        try {
                            await api.auth.logout();
                        } catch {
                            // best-effort — local state is cleared regardless
                        }
                        set({ user: null, isAuthenticated: false }, false, 'auth/logout');
                    },

                    updateProfile: (data) => {
                        set((state) => ({
                            user: state.user ? { ...state.user, ...data } : null,
                        }), false, 'auth/updateProfile');
                    },

                    fetchMe: async () => {
                        // Validity is determined by the cookie; just ask the server.
                        try {
                            const user = await api.auth.me();
                            set({ user: mapUser(user), isAuthenticated: true }, false, 'auth/fetchMe');
                        } catch (err) {
                            const status = (err as { status?: number }).status;
                            if (status === 401) {
                                set({ user: null, isAuthenticated: false }, false, 'auth/fetchMeFailure');
                            }
                        }
                    },
                },
            }),
            {
                name: 'geradoc-storage-v2',
                partialize: (state) => ({
                    user: state.user,
                    isAuthenticated: state.isAuthenticated,
                }),
            }
        ),
        { name: 'MestreDocs Store' }
    )
);

// Selector hooks
export const useAuthActions = () => useAppStore((state) => state.actions);
export const useUser = () => useAppStore((state) => state.user);
export const useIsAuthenticated = () => useAppStore((state) => state.isAuthenticated);
export const useIsAuthLoading = () => useAppStore((state) => state.loading);

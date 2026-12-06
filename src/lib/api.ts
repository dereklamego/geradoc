// Centralized API client. Auth is carried by an httpOnly cookie set by the
// backend (XSS-safe) — the browser attaches it automatically via
// `credentials: 'include'`, so there is no token handling on the client.
// All requests go through here — no manual fetch calls in components.

import type { IClient, IDocument, IService } from '@/types';

// Shape returned by the backend auth endpoints (login/register/me). Differs
// from the frontend IUser: plan is uppercase and company data is nested under
// companyProfile. Mapped to IUser in the store (mapUser).
export interface BackendUser {
    id: string;
    name: string;
    email: string;
    role: 'USER' | 'BETA' | 'ADMIN';
    plan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL';
    emailVerified?: boolean;
    hasPassword?: boolean;
    stripeCustomerId?: string | null;
    companyProfile?: {
        companyName: string;
        document: string | null;
        phone: string | null;
        address: string | null;
        brandColor: string | null;
        logoUrl: string | null;
    } | null;
    billing?: {
        monthlyUsage: number;
        monthlyLimit: number | null;
        currentPeriodStart: string;
        currentPeriodEnd: string;
        scheduledPlan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL' | null;
        scheduledPlanChangeAt: string | null;
    };
    subscription?: {
        status: string;
        currentPeriodEnd: string;
        cancelAtPeriodEnd: boolean;
        billingCycle?: 'monthly' | 'quarterly' | 'yearly' | null;
    } | null;
}

// Company profile data exposed by the /profile endpoints.
export interface ProfileData {
    name?: string;
    document?: string;
    phone?: string;
    address?: string;
    brandColor?: string;
    logoUrl?: string | null;
}

// In-progress state of the Generator wizard, autosaved as a draft.
export interface GeneratorDraft {
    step: number;
    docType: IDocument['type'];
    client: IClient | null;
    services: IDocument['items'];
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const isDev = import.meta.env.DEV;

// Error thrown by the API client, carrying the HTTP status and parsed body.
export interface ApiError extends Error {
    status: number;
    body?: unknown;
}

function makeApiError(message: string, status: number, body?: unknown): ApiError {
    const err = new Error(message) as ApiError;
    err.status = status;
    err.body = body;
    return err;
}

// --- Core fetch wrapper ---
async function apiFetch<T>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    const headers: Record<string, string> = {
        ...(options.headers as Record<string, string>),
    };

    if (options.body) {
        headers['Content-Type'] = 'application/json';
    }

    const fullUrl = `${API_URL}${path}`;
    const res = await fetch(fullUrl, {
        ...options,
        headers,
        credentials: 'include', // send/receive the httpOnly auth cookie
    });

    // A 401 from the sign-in endpoints means "wrong credentials", not "session
    // expired": surface the reason instead of redirecting.
    const isSignIn = path === '/auth/login' || path === '/auth/google';
    if (res.status === 401 && isSignIn) {
        const body = await res.json().catch(() => ({}));
        const message = path === '/auth/login'
            ? 'E-mail ou senha incorretos.'
            : (body as { message?: string }).message || 'Não foi possível entrar com o Google.';
        throw makeApiError(message, 401, body);
    }

    if (res.status === 401) {
        // Cookie is invalid/expired. Redirect to login unless already there.
        // /auth/me is the session probe run on every page load: a visitor who is
        // simply not logged in must stay on the public page they opened.
        if (path !== '/auth/me' && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
            window.location.href = '/login';
        }
        throw makeApiError('Session expired. Please login again.', 401);
    }

    if (!res.ok) {
        const body = await res.json().catch(() => ({ message: `HTTP Error ${res.status}` }));
        const message = (body as { message?: string }).message || `HTTP Error ${res.status}`;
        if (isDev) console.error('[apiFetch]', options.method || 'GET', fullUrl, 'error:', body);
        throw makeApiError(message, res.status, body);
    }

    // 204 No Content
    if (res.status === 204) return undefined as unknown as T;

    return res.json() as Promise<T>;
}

interface AuthConfig {
    googleClientId: string | null;
    turnstileSiteKey: string | null;
}
let authConfig: Promise<AuthConfig> | null = null;

// --- API namespaces ---
export const api = {
    auth: {
        // The JWT is delivered as an httpOnly cookie; only the user is in the body.
        login: (email: string, password: string) =>
            apiFetch<{ user: BackendUser }>('/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password }),
            }),

        // captchaToken: Cloudflare Turnstile token, when the backend asks for one.
        register: (name: string, email: string, password: string, captchaToken?: string) =>
            apiFetch<{ user: BackendUser }>('/auth/register', {
                method: 'POST',
                body: JSON.stringify({ name, email, password, captchaToken, acceptTerms: true }),
            }),

        // Links sent by e-mail: work without a session.
        verifyEmail: (token: string) =>
            apiFetch<{ ok: true }>('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),

        forgotPassword: (email: string) =>
            apiFetch<{ ok: true }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

        resetPassword: (token: string, password: string) =>
            apiFetch<{ ok: true }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),

        // Logged in. Ends the other sessions; this one gets a new cookie.
        changePassword: (currentPassword: string, newPassword: string) =>
            apiFetch<{ ok: true }>('/auth/change-password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword }),
            }),

        logoutAll: () => apiFetch<void>('/auth/logout-all', { method: 'POST' }),

        // password for accounts that have one; otherwise confirmation = "EXCLUIR".
        deleteAccount: (confirm: { password?: string; confirmation?: string }) =>
            apiFetch<void>('/auth/account', { method: 'DELETE', body: JSON.stringify(confirm) }),

        // Sign in / sign up with a Google ID token (from Google Identity Services).
        google: (credential: string) =>
            apiFetch<{ user: BackendUser }>('/auth/google', {
                method: 'POST',
                body: JSON.stringify({ credential }),
            }),

        // Public settings for the login screen (null = feature disabled), fetched
        // once per page load and shared by the Google button and the anti-bot check.
        config: () => {
            authConfig ??= apiFetch<AuthConfig>('/auth/config').catch((err) => {
                authConfig = null;
                throw err;
            });
            return authConfig;
        },

        logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),

        me: () => apiFetch<BackendUser>('/auth/me'),

        changePlan: (plan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL') =>
            apiFetch<{
                plan: string;
                scheduledPlan: string | null;
                scheduledPlanChangeAt: string | null;
                kind: 'noop' | 'scheduled-downgrade' | 'immediate-upgrade';
            }>('/auth/plan', {
                method: 'PATCH',
                body: JSON.stringify({ plan }),
            }),

        cancelScheduledPlan: () =>
            apiFetch<{ plan: string; scheduledPlan: null; scheduledPlanChangeAt: null }>(
                '/auth/plan/scheduled',
                { method: 'DELETE' }
            ),
    },

    documents: {
        list: (params?: { page?: number; limit?: number; q?: string }) => {
            const qs = new URLSearchParams();
            if (params?.page) qs.set('page', String(params.page));
            if (params?.limit) qs.set('limit', String(params.limit));
            if (params?.q) qs.set('q', params.q);
            return apiFetch<{ items: any[]; total: number; page: number; limit: number }>(
                `/documents?${qs}`
            );
        },

        // The body is the document itself (type, client, items...); the backend
        // stores it as the document content and assigns number/date.
        create: (data: Omit<IDocument, 'id' | 'documentNumber' | 'date'>) =>
            apiFetch<IDocument>('/documents', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        get: (id: string) => apiFetch<any>(`/documents/${id}`),

        update: (id: string, data: Partial<{ title: string; content: any; status: string }>) =>
            apiFetch<any>(`/documents/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            apiFetch<void>(`/documents/${id}`, { method: 'DELETE' }),

        autosave: (id: string, content: any) =>
            apiFetch<any>(`/documents/${id}/autosave`, {
                method: 'PUT',
                body: JSON.stringify({ content }),
            }),

        // Generator wizard draft (one per user). It is not a document yet: it
        // has no number and doesn't count against the monthly limit.
        getDraft: () =>
            apiFetch<{ draft: { content: GeneratorDraft; updatedAt: string } | null }>('/documents/draft'),

        saveDraft: (content: GeneratorDraft) =>
            apiFetch<{ updatedAt: string }>('/documents/draft', {
                method: 'PUT',
                body: JSON.stringify({ content }),
            }),

        deleteDraft: () => apiFetch<void>('/documents/draft', { method: 'DELETE' }),
    },

    payments: {
        plans: () => apiFetch<any[]>('/payments/plans'),

        createCheckout: (plan: string, billingCycle: string) =>
            apiFetch<{ url: string }>('/payments/create-checkout-session', {
                method: 'POST',
                body: JSON.stringify({ plan, billingCycle }),
            }),

        createPortal: () =>
            apiFetch<{ url: string }>('/payments/create-portal-session', {
                method: 'POST',
            }),

        getMethod: () =>
            apiFetch<{ paymentMethod: { brand: string; last4: string; expMonth: number; expYear: number } | null }>(
                '/payments/method'
            ),

        cancelSubscription: () =>
            apiFetch<{ message: string }>('/payments/cancel-subscription', { method: 'POST' }),

        // Undoes a cancellation scheduled for the end of the period.
        resumeSubscription: () =>
            apiFetch<{ resumed: boolean }>('/payments/resume-subscription', { method: 'POST' }),

        // Plan/cycle change of an existing subscription: upgrade now (prorated
        // charge), downgrade at period end, FREE = cancel at period end.
        changePlan: (plan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL', billingCycle: string) =>
            apiFetch<
                | { kind: 'noop' }
                | { kind: 'upgraded'; plan: string }
                | { kind: 'scheduled'; plan: string; effectiveAt: string }
                | { kind: 'cancel-scheduled'; effectiveAt: string }
            >('/payments/change-plan', {
                method: 'POST',
                body: JSON.stringify({ plan, billingCycle }),
            }),

        cancelScheduledChange: () =>
            apiFetch<{ plan: string }>('/payments/scheduled-change', { method: 'DELETE' }),
    },

    clients: {
        list: () => apiFetch<IClient[]>('/clients'),

        get: (id: string) => apiFetch<IClient>(`/clients/${id}`),

        // History of one client: its documents (newest first) + summary.
        documents: (id: string) =>
            apiFetch<{
                items: IDocument[];
                summary: { total: number; received: number; lastDocumentAt: string | null };
            }>(`/clients/${id}/documents`),

        create: (data: Omit<IClient, 'id'>) =>
            apiFetch<IClient>('/clients', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: Partial<IClient>) =>
            apiFetch<IClient>(`/clients/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            apiFetch<void>(`/clients/${id}`, { method: 'DELETE' }),
    },

    profile: {
        get: () => apiFetch<ProfileData>('/profile'),

        update: (data: Partial<ProfileData>) =>
            apiFetch<ProfileData>('/profile', {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        updateLogo: (base64: string) =>
            apiFetch<{ logoUrl: string }>('/profile/logo', {
                method: 'PATCH',
                body: JSON.stringify({ base64 }),
            }),
    },

    services: {
        list: () => apiFetch<IService[]>('/services'),

        create: (data: Omit<IService, 'id'>) =>
            apiFetch<IService>('/services', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: Partial<IService>) =>
            apiFetch<IService>(`/services/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            apiFetch<void>(`/services/${id}`, { method: 'DELETE' }),
    },

    admin: {
        stats: () => apiFetch<{
            mrr: number;
            mrrGrowth: number | null;
            activeUsers: number;
            newThisWeek: number;
            docsToday: number;
            docsThisMonth: number;
            docsGrowth: number | null;
            churnRate: string;
            planDistribution: { FREE: number; PROFISSIONAL: number; EMPRESARIAL: number };
        }>('/admin/stats'),

        users: () => apiFetch<{ users: any[] }>('/admin/users'),

        finance: () => apiFetch<{ subscriptions: any[] }>('/admin/finance'),

        setPlan: (userId: string, plan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL') =>
            apiFetch<{ id: string; plan: string }>(`/admin/users/${userId}/plan`, {
                method: 'PATCH',
                body: JSON.stringify({ plan }),
            }),

        setRole: (userId: string, role: 'USER' | 'ADMIN' | 'BETA') =>
            apiFetch<{ id: string; role: string }>(`/admin/users/${userId}/role`, {
                method: 'PATCH',
                body: JSON.stringify({ role }),
            }),

        events: (params?: { limit?: number; offset?: number; userId?: string }) => {
            const qs = new URLSearchParams();
            if (params?.limit) qs.set('limit', String(params.limit));
            if (params?.offset) qs.set('offset', String(params.offset));
            if (params?.userId) qs.set('userId', params.userId);
            return apiFetch<{ events: any[]; total: number }>(`/admin/events?${qs}`);
        },
    },
};


import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';

// --- DOCUMENTS ---
export const useDocuments = (params?: { page?: number; limit?: number; q?: string }) => {
    return useQuery({
        queryKey: ['documents', params],
        queryFn: () => api.documents.list(params),
        // Keep the current rows on screen while the next page / search loads.
        placeholderData: keepPreviousData,
    });
};

export const useCreateDocument = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (doc: Parameters<typeof api.documents.create>[0]) =>
            api.documents.create(doc),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
            queryClient.invalidateQueries({ queryKey: ['clients'] });
        },
    });
};

export const useUpdateDocument = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, ...data }: { id: string; title?: string; content?: any; status?: string }) =>
            api.documents.update(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
        },
    });
};

export const useDeleteDocument = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.documents.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['documents'] });
        },
    });
};

export const useDocument = (id: string) => {
    return useQuery({
        queryKey: ['documents', id],
        queryFn: () => api.documents.get(id),
        enabled: !!id,
    });
};

// --- PAYMENTS ---
export const usePlans = () => {
    return useQuery({
        queryKey: ['plans'],
        queryFn: () => api.payments.plans(),
    });
};

export const useCreateCheckout = () => {
    return useMutation({
        mutationFn: ({ plan, billingCycle }: { plan: string; billingCycle: string }) => api.payments.createCheckout(plan, billingCycle),
        onSuccess: ({ url }) => {
            window.location.href = url;
        },
    });
};

export const useCreatePortal = () => {
    return useMutation({
        mutationFn: () => api.payments.createPortal(),
        onSuccess: ({ url }) => {
            window.location.href = url;
        },
    });
};

// O usuário logado NÃO é carregado por aqui: a única fonte é o store
// (useUser / fetchMe em useAppStore), já normalizado para o formato do front.

// --- CLIENTS ---
export const useClients = () => {
    return useQuery({
        queryKey: ['clients'],
        queryFn: () => api.clients.list(),
    });
};

export const useClient = (id: string | undefined) => {
    return useQuery({
        queryKey: ['clients', id],
        queryFn: () => api.clients.get(id!),
        enabled: !!id,
        retry: false,
    });
};

export const useClientDocuments = (id: string | undefined) => {
    return useQuery({
        queryKey: ['clients', id, 'documents'],
        queryFn: () => api.clients.documents(id!),
        enabled: !!id,
        retry: false,
    });
};

export const useCreateClient = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: any) => api.clients.create(data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['clients'] });
        },
    });
};

export const useUpdateClient = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, ...data }: { id: string; [key: string]: any }) =>
            api.clients.update(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['clients'] });
        },
    });
};

export const useDeleteClient = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.clients.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['clients'] });
        },
    });
};

// --- SERVICES (catalog) ---
export const useServices = () => {
    return useQuery({
        queryKey: ['services'],
        queryFn: () => api.services.list(),
    });
};

export const useCreateService = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: any) => api.services.create(data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['services'] });
        },
    });
};

export const useUpdateService = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, ...data }: { id: string; [key: string]: any }) =>
            api.services.update(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['services'] });
        },
    });
};

export const useDeleteService = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.services.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['services'] });
        },
    });
};

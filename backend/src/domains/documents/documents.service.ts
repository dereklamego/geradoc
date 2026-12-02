import { DocumentRepository } from './documents.repository.ts';
import { PLAN_LIMITS } from '../../shared/plans/limits.ts';
import { reserveUsageSlot, releaseUsageSlot } from '../../shared/billing/billing.service.ts';

function mapDocument(doc: any) {
    if (!doc) return doc;
    const content = doc.content || {};
    return {
        ...doc,
        ...content,
        id: doc.id,
        // Server-assigned fields always win over whatever is inside content.
        documentNumber: doc.documentNumber,
        date: doc.createdAt,
    };
}

// Max size of a Generator draft (serialized). Drafts hold a client snapshot
// and a handful of line items — anything bigger isn't a real draft.
const MAX_DRAFT_BYTES = 100 * 1024;

export class DocumentService {
    constructor(private documentRepository: DocumentRepository) { }

    async list(userId: string, page = 1, limit = 10, search?: string) {
        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
            this.documentRepository.findMany(userId, skip, limit, search),
            this.documentRepository.count(userId, search),
        ]);

        return { items: items.map(mapDocument), total, page, limit };
    }

    async getById(id: string, userId: string) {
        const document = await this.documentRepository.findFirst(id, userId);

        if (!document) {
            throw new Error('Document not found');
        }

        return mapDocument(document);
    }

    async create(userId: string, data: any) {
        const user = await this.documentRepository.getUserPlan(userId);

        // Enforce the monthly document limit for the user's plan. monthlyUsage
        // is reset per billing period (see billing.service syncBilling).
        const limit = user ? PLAN_LIMITS[user.plan].monthlyDocuments : Infinity;
        const limitError = () => {
            const error = new Error(
                `Limite do plano atingido (máx. ${limit} documentos/mês). Faça upgrade para gerar mais.`
            );
            (error as any).statusCode = 403;
            return error;
        };
        if (user && user.monthlyUsage >= limit) throw limitError();

        // Link the document to its client through the real column — but only
        // if that client actually belongs to this user (never trust the body).
        const clientId = typeof data.clientId === 'string'
            && await this.documentRepository.clientBelongsToUser(data.clientId, userId)
            ? data.clientId
            : null;

        const title = `${data.type || 'Documento'} - ${data.clientName || 'Cliente'}`;
        const createObj = {
            title,
            content: data,
            clientId,
        };

        // Reserva a vaga na cota antes de criar (atômico: evita passar do limite
        // com dois envios simultâneos) e devolve a vaga se a criação falhar.
        if (user && !(await reserveUsageSlot(userId, limit))) throw limitError();

        let result;
        try {
            result = await this.documentRepository.create(userId, createObj as any);
        } catch (err) {
            if (user) await releaseUsageSlot(userId).catch(() => undefined);
            throw err;
        }

        // The wizard is done: its autosaved draft is no longer needed.
        // Best-effort — the document is already saved at this point.
        try {
            await this.documentRepository.deleteDraft(userId);
        } catch (err) {
            console.error('[documents] failed to clear draft after create:', err);
        }

        return mapDocument(result);
    }

    // History of one client: its documents plus a small summary. "received"
    // sums only Recibos, matching how the dashboard computes revenue (an
    // Orçamento/OS/Recibo for the same job would otherwise be counted 3x).
    async listByClient(userId: string, clientId: string) {
        const documents = await this.documentRepository.findByClient(userId, clientId);
        const items = documents.map(mapDocument);

        const received = items
            .filter((d: any) => d.type === 'Recibo')
            .reduce((sum: number, d: any) => sum + (Number(d.value) || 0), 0);

        return {
            items,
            summary: {
                total: items.length,
                received,
                lastDocumentAt: items[0]?.date ?? null,
            },
        };
    }

    async getDraft(userId: string) {
        const draft = await this.documentRepository.findDraft(userId);
        return draft ? { content: draft.content, updatedAt: draft.updatedAt } : null;
    }

    async saveDraft(userId: string, content: unknown) {
        if (!content || typeof content !== 'object' || Array.isArray(content)) {
            const error = new Error('Rascunho inválido.');
            (error as any).statusCode = 400;
            throw error;
        }
        if (Buffer.byteLength(JSON.stringify(content)) > MAX_DRAFT_BYTES) {
            const error = new Error('Rascunho grande demais.');
            (error as any).statusCode = 413;
            throw error;
        }
        const draft = await this.documentRepository.saveDraft(userId, content);
        return { updatedAt: draft.updatedAt };
    }

    async deleteDraft(userId: string) {
        await this.documentRepository.deleteDraft(userId);
    }

    async update(id: string, userId: string, data: any) {
        const document = await this.documentRepository.findFirst(id, userId);
        if (!document) {
            throw new Error('Document not found');
        }

        const updateData: any = {};
        
        updateData.title = `${data.type || (document.content as any)?.type || 'Documento'} - ${data.clientName || (document.content as any)?.clientName || 'Cliente'}`;
        updateData.content = { ...(document.content as any || {}), ...data };
        updateData.version = document.version + 1;
        
        if (data.status) updateData.status = data.status;

        const result = await this.documentRepository.update(id, userId, updateData);
        return mapDocument(result);
    }

    async delete(id: string, userId: string) {
        await this.getById(id, userId);

        return this.documentRepository.update(id, userId, { isDeleted: true });
    }
}

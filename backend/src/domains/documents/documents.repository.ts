import { prisma } from '../../shared/db/prisma.ts';
import { CreateDocumentInput } from './documents.schema.ts';

// Shared by findMany/count so the page and its total always agree.
// The title is "<type> - <client name>", so a text search covers both; a
// purely numeric search also matches the sequential document number.
function buildListWhere(userId: string, search?: string) {
    const where: any = {
        userId,
        isDeleted: false,
    };

    const term = search?.trim();
    if (term) {
        const or: any[] = [{ title: { contains: term, mode: 'insensitive' } }];
        if (/^\d{1,9}$/.test(term)) or.push({ documentNumber: Number(term) });
        where.OR = or;
    }

    return where;
}

export class DocumentRepository {
    async findMany(userId: string, skip: number, take: number, search?: string) {
        return prisma.document.findMany({
            where: buildListWhere(userId, search),
            skip,
            take,
            orderBy: { updatedAt: 'desc' },
            include: { folder: true, template: true },
        });
    }

    async count(userId: string, search?: string) {
        return prisma.document.count({ where: buildListWhere(userId, search) });
    }

    // Every (non-deleted) document generated for one client, newest first.
    async findByClient(userId: string, clientId: string) {
        return prisma.document.findMany({
            where: { userId, clientId, isDeleted: false },
            orderBy: { createdAt: 'desc' },
        });
    }

    async clientBelongsToUser(clientId: string, userId: string) {
        const client = await prisma.client.findFirst({ where: { id: clientId, userId }, select: { id: true } });
        return client !== null;
    }

    // --- Generator draft (one per user) ---
    async findDraft(userId: string) {
        return prisma.documentDraft.findUnique({ where: { userId } });
    }

    async saveDraft(userId: string, content: any) {
        return prisma.documentDraft.upsert({
            where: { userId },
            create: { userId, content },
            update: { content },
        });
    }

    async deleteDraft(userId: string) {
        await prisma.documentDraft.deleteMany({ where: { userId } });
    }

    async findFirst(id: string, userId: string) {
        return prisma.document.findFirst({
            where: { id, userId, isDeleted: false },
            include: { folder: true, template: true },
        });
    }

    // Atomically claims the next document number for this user (so two
    // concurrent creates never collide) and creates the document with it,
    // in a single transaction.
    async create(userId: string, data: CreateDocumentInput & { clientId?: string | null }) {
        return prisma.$transaction(async (tx) => {
            const user = await tx.user.update({
                where: { id: userId },
                data: { nextDocumentNumber: { increment: 1 } },
                select: { nextDocumentNumber: true },
            });
            const documentNumber = user.nextDocumentNumber - 1;

            return tx.document.create({
                data: {
                    ...data,
                    documentNumber,
                    userId,
                },
            });
        });
    }

    async update(id: string, userId: string, data: any) {
        return prisma.document.update({
            where: { id, userId },
            data,
        });
    }

    async getUserPlan(userId: string) {
        return prisma.user.findUnique({
            where: { id: userId },
            select: { plan: true, monthlyUsage: true },
        });
    }
}

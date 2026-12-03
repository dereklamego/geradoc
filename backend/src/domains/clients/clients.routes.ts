import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../shared/db/prisma.ts';
import { authenticate } from '../../shared/http/middlewares/auth.middleware.ts';
import { validate } from '../../shared/validate.ts';
import { isValidCpf, isValidCnpj } from '../../shared/validation/br-document.ts';
import { DocumentRepository } from '../documents/documents.repository.ts';
import { DocumentService } from '../documents/documents.service.ts';

// Explicit allow-list of client fields. The body is never spread into Prisma
// as-is: that would let a request set columns it shouldn't (e.g. userId).
const clientSchema = z.object({
    name: z.string().trim().min(1, 'Informe o nome do cliente.').max(255),
    type: z.enum(['PF', 'PJ'], { message: 'Tipo deve ser PF ou PJ.' }),
    document: z.string().trim().max(32).default(''),
    phone: z.string().trim().max(32).default(''),
    address: z.string().trim().max(500).default(''),
    email: z.string().trim().max(255).nullish(),
});

const clientUpdateSchema = z.object({
    name: z.string().trim().min(1, 'Informe o nome do cliente.').max(255).optional(),
    type: z.enum(['PF', 'PJ'], { message: 'Tipo deve ser PF ou PJ.' }).optional(),
    document: z.string().trim().max(32).optional(),
    phone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(500).optional(),
    email: z.string().trim().max(255).nullish(),
});

// The document is optional, but when present it must be a real CPF (PF) or
// CNPJ (PJ) — check digits included. Returns the error message, or null.
function documentError(type: string, document: string): string | null {
    if (!document) return null;
    if (type === 'PJ') return isValidCnpj(document) ? null : 'CNPJ inválido.';
    return isValidCpf(document) ? null : 'CPF inválido.';
}

const documentService = new DocumentService(new DocumentRepository());

export async function clientsRoutes(app: FastifyInstance) {
    // Uses the shared `authenticate` middleware so syncBilling runs here too
    // (see documents.routes.ts for the full rationale).
    app.addHook('preHandler', authenticate);

    app.get('/', async (request, reply) => {
        const userId = (request.user as any).id;
        const clients = await prisma.client.findMany({ where: { userId } });
        return reply.send(clients);
    });

    app.post('/', async (request, reply) => {
        const userId = (request.user as any).id;
        const data = validate(clientSchema, request.body);

        const error = documentError(data.type, data.document);
        if (error) {
            return reply.status(400).send({ message: error, code: 'INVALID_DOCUMENT' });
        }

        const client = await prisma.client.create({
            data: {
                ...data,
                userId,
            },
        });
        return reply.status(201).send(client);
    });

    app.get('/:id', async (request, reply) => {
        const userId = (request.user as any).id;
        const { id } = request.params as { id: string };
        const client = await prisma.client.findFirst({ where: { id, userId } });
        if (!client) {
            return reply.status(404).send({ message: 'Client not found' });
        }
        return reply.send(client);
    });

    // History: every document generated for this client + summary.
    app.get('/:id/documents', async (request, reply) => {
        const userId = (request.user as any).id;
        const { id } = request.params as { id: string };
        const client = await prisma.client.findFirst({ where: { id, userId }, select: { id: true } });
        if (!client) {
            return reply.status(404).send({ message: 'Client not found' });
        }
        return reply.send(await documentService.listByClient(userId, id));
    });

    app.patch('/:id', async (request, reply) => {
        const userId = (request.user as any).id;
        const { id } = request.params as { id: string };
        const data = validate(clientUpdateSchema, request.body);
        const client = await prisma.client.findFirst({ where: { id, userId } });
        if (!client) {
            return reply.status(404).send({ message: 'Client not found' });
        }

        // Re-validate the document only when it (or the PF/PJ type it is
        // checked against) changes, so a client saved before this rule
        // existed can still have its other fields edited.
        const nextType = data.type ?? client.type;
        const nextDocument = data.document ?? client.document;
        if (nextType !== client.type || nextDocument !== client.document) {
            const error = documentError(nextType, nextDocument);
            if (error) {
                return reply.status(400).send({ message: error, code: 'INVALID_DOCUMENT' });
            }
        }

        const updated = await prisma.client.update({
            where: { id },
            data,
        });
        return reply.send(updated);
    });

    app.delete('/:id', async (request, reply) => {
        const userId = (request.user as any).id;
        const { id } = request.params as { id: string };
        const client = await prisma.client.findFirst({ where: { id, userId } });
        if (!client) {
             return reply.status(404).send({ message: 'Client not found' });
        }
        await prisma.client.delete({ where: { id } });
        return reply.status(204).send();
    });
}

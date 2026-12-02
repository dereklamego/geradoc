import { FastifyInstance } from 'fastify';
import { DocumentService } from './documents.service.ts';
import { DocumentRepository } from './documents.repository.ts';
import { authenticate } from '../../shared/http/middlewares/auth.middleware.ts';

const documentRepository = new DocumentRepository();
const documentService = new DocumentService(documentRepository);

export async function documentRoutes(app: FastifyInstance) {
    // All routes require authentication. Uses the shared `authenticate`
    // middleware (not @fastify/jwt's request.jwtVerify() directly) so that
    // syncBilling runs on every authenticated request here too — otherwise
    // billing cycle rollover and scheduled downgrades never apply for users
    // who only ever touch documents/clients/services.
    app.addHook('preHandler', authenticate);

    // GET /api/documents
    app.get('/', async (request, reply) => {
        const query: any = request.query;
        const result = await documentService.list(
            (request.user as any).id,
            Math.max(1, Math.floor(Number(query.page)) || 1),
            Math.min(200, Math.max(1, Math.floor(Number(query.limit)) || 10)),
            typeof query.q === 'string' ? query.q : undefined
        );
        return reply.send(result);
    });

    // --- Generator draft (autosave of the wizard) ---
    // Registered before '/:id' for readability; the router matches the static
    // '/draft' segment ahead of the ':id' param either way.

    // GET /api/documents/draft
    app.get('/draft', async (request, reply) => {
        const draft = await documentService.getDraft((request.user as any).id);
        return reply.send({ draft });
    });

    // PUT /api/documents/draft
    app.put('/draft', async (request, reply) => {
        const body = request.body as any;
        const saved = await documentService.saveDraft((request.user as any).id, body?.content);
        return reply.send(saved);
    });

    // DELETE /api/documents/draft
    app.delete('/draft', async (request, reply) => {
        await documentService.deleteDraft((request.user as any).id);
        return reply.status(204).send();
    });

    // POST /api/documents
    app.post('/', async (request, reply) => {
        const body = request.body as any;
        try {
            const document = await documentService.create((request.user as any).id, body);
            return reply.status(201).send(document);
        } catch (error: any) {
            // The service signals "monthly plan limit reached" with a 403.
            if (error.statusCode === 403) {
                return reply.status(403).send({ message: error.message, code: 'LIMIT_EXCEEDED' });
            }
            throw error;
        }
    });

    // GET /api/documents/:id
    app.get('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };
        try {
            const document = await documentService.getById(id, (request.user as any).id);
            return reply.send(document);
        } catch (error: any) {
            if (error.message === 'Document not found') {
                return reply.status(404).send({ message: error.message, code: 'NOT_FOUND' });
            }
            throw error;
        }
    });

    // PATCH /api/documents/:id
    app.patch('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };
        const body = request.body as any;
        const document = await documentService.update(id, (request.user as any).id, body);
        return reply.send(document);
    });

    // DELETE /api/documents/:id
    app.delete('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };
        await documentService.delete(id, (request.user as any).id);
        return reply.send({ message: 'Document deleted successfully' });
    });

    // PUT /api/documents/:id/autosave
    app.put('/:id/autosave', async (request, reply) => {
        const { id } = request.params as { id: string };
        const body = request.body as any;
        const document = await documentService.update(id, (request.user as any).id, { content: body.content });
        return reply.send({ message: 'Autosaved', version: document.version, updatedAt: document.updatedAt });
    });
}

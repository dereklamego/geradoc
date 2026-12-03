import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ProfileRepository } from './profile.repository.ts';
import { ProfileService } from './profile.service.ts';
import { isValidCpfOrCnpj } from '../../shared/validation/br-document.ts';
import { PLAN_LIMITS } from '../../shared/plans/limits.ts';
import { prisma } from '../../shared/db/prisma.ts';

const updateProfileSchema = z.object({
    name: z.string().min(1).optional(),
    document: z.string().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

const updateLogoSchema = z.object({
    base64: z.string()
        .refine((v) => v.startsWith('data:image/'), 'Must be a base64 image data URL')
        .refine((v) => {
            const bytes = Buffer.from(v.split(',')[1] ?? '', 'base64').length;
            return bytes <= 300 * 1024; // 300 KB after compression
        }, 'Image exceeds 300 KB after compression'),
});

export async function profileRoutes(app: FastifyInstance) {
    const service = new ProfileService(new ProfileRepository());

    app.get('/', { preHandler: [app.authenticate] }, async (request) => {
        const userId = (request as any).user.id;
        return service.getProfile(userId);
    });

    app.patch('/', { preHandler: [app.authenticate] }, async (request, reply) => {
        const userId = (request as any).user.id;
        const data = updateProfileSchema.parse(request.body);

        // CPF/CNPJ is optional, but when set it must have valid check digits.
        // Only checked when the value actually changes, so a profile saved
        // before this rule existed can still update its other fields.
        const document = data.document?.trim();
        if (document) {
            const current = await service.getProfile(userId);
            if (document !== current?.document && !isValidCpfOrCnpj(document)) {
                return reply.status(400).send({
                    error: 'Validation Error',
                    message: 'CPF ou CNPJ inválido.',
                    code: 'INVALID_DOCUMENT',
                });
            }
        }

        const profile = await service.updateProfile(userId, data);
        return reply.send(profile);
    });

    app.patch('/logo', { preHandler: [app.authenticate] }, async (request, reply) => {
        const userId = (request as any).user.id;
        const owner = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
        if (!owner || !PLAN_LIMITS[owner.plan].customLogo) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'Logo personalizada está disponível nos planos Profissional e Empresarial.',
            });
        }
        const { base64 } = updateLogoSchema.parse(request.body);
        const result = await service.updateLogo(userId, base64);
        return reply.send(result);
    });
}

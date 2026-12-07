import { prisma } from '../../shared/db/prisma.ts';

export class AuthRepository {
    async findByEmail(email: string) {
        return prisma.user.findUnique({ where: { email } });
    }

    async findById(id: string) {
        return prisma.user.findUnique({
            where: { id },
            include: {
                subscription: true,
                companyProfile: true,
            },
        });
    }

    async findByGoogleId(googleId: string) {
        return prisma.user.findUnique({ where: { googleId } });
    }

    async linkGoogle(userId: string, googleId: string) {
        return prisma.user.update({ where: { id: userId }, data: { googleId } });
    }

    async create(data: {
        email: string;
        passwordHash: string | null;
        name: string;
        googleId?: string;
        emailVerifiedAt?: Date;
        termsAcceptedAt?: Date;
        termsVersion?: string;
    }) {
        return prisma.user.create({
            data,
        });
    }

    async updateSubscription(userId: string, data: any) {
        return prisma.user.update({
            where: { id: userId },
            data,
        });
    }

    async updatePlan(userId: string, plan: 'FREE' | 'PROFISSIONAL' | 'EMPRESARIAL') {
        return prisma.user.update({
            where: { id: userId },
            data: { plan },
        });
    }
}

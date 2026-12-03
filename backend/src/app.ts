import Fastify, { FastifyInstance, FastifyError } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import cookie from '@fastify/cookie';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { ZodError } from 'zod';
import * as dotenv from 'dotenv';
import fastifyRawBody from 'fastify-raw-body';
import { authRoutes } from './domains/auth/auth.routes.ts';
import { documentRoutes } from './domains/documents/documents.routes.ts';
import { paymentsRoutes } from './domains/payments/payments.routes.ts';
import { clientsRoutes } from './domains/clients/clients.routes.ts';
import { servicesRoutes } from './domains/services/services.routes.ts';
import { profileRoutes } from './domains/profile/profile.routes.ts';
import { adminRoutes } from './domains/admin/admin.routes.ts';
import { authenticate } from './shared/http/middlewares/auth.middleware.ts';
import { checkHealth } from './shared/health/health.service.ts';
import { env } from './config/env.ts';

dotenv.config();

export const buildApp = async (): Promise<FastifyInstance> => {
    const app = Fastify({
        logger: true,
    });

    // Security Plugins
    await app.register(helmet);
    // Cookies are credentialed, so CORS must name an explicit origin (not '*')
    // and allow credentials, otherwise the browser refuses to send the cookie.
    await app.register(cors, {
        origin: env.FRONTEND_URL,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    });

    // Provide raw body buffering for Stripe Webhooks securely.
    // Must run BEFORE the JSON body parser consumes the stream.
    await app.register(fastifyRawBody, {
        field: 'rawBody',
        global: false,
        encoding: false,    // keep as Buffer
        runFirst: true,     // intercept before preParsing hooks
        routes: ['/api/payments/webhook'], // explicit allow-list
    });

    // Cookie parser — required to read/write the httpOnly auth cookie.
    await app.register(cookie);

    // Authentication Plugin — uses validated env (no silent fallback).
    // The JWT is read from the httpOnly cookie (see auth.middleware).
    await app.register(jwt, {
        secret: env.JWT_SECRET,
        sign: { expiresIn: '7d' },
        cookie: { cookieName: env.AUTH_COOKIE_NAME, signed: false },
    });
    app.log.info({ jwtSecretLen: env.JWT_SECRET.length }, '[boot] JWT plugin registered');

    // Swagger Documentation
    await app.register(swagger, {
        openapi: {
            info: {
                title: 'MestreDocs API',
                description: 'Backend for MestreDocs Application',
                version: '1.0.0',
            },
            servers: [
                {
                    url: `http://localhost:${process.env.PORT || 3000}`,
                },
            ],
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                    },
                },
            },
        },
    });

    await app.register(swaggerUi, {
        routePrefix: '/docs',
    });

    // Global Error Handler
    app.setErrorHandler((error: FastifyError, _request, reply) => {
        if (error instanceof ZodError) {
            return reply.status(400).send({
                error: 'Validation Error',
                message: 'Invalid input data',
                code: 'BAD_REQUEST',
                issues: error.issues,
            });
        }

        if (error.statusCode) {
            return reply.status(error.statusCode).send({
                error: error.name,
                message: error.message,
                code: error.code || 'UNKNOWN_ERROR',
            });
        }

        app.log.error(error);
        return reply.status(500).send({
            error: 'Internal Server Error',
            message: 'An unexpected error occurred.',
            code: 'INTERNAL_SERVER_ERROR',
        });
    });

    // Decorated Authenticate Middleware
    app.decorate('authenticate', authenticate);

    // Routes
    await app.register(authRoutes, { prefix: '/api/auth' });
    await app.register(documentRoutes, { prefix: '/api/documents' });
    await app.register(paymentsRoutes, { prefix: '/api/payments' });
    await app.register(clientsRoutes, { prefix: '/api/clients' });
    await app.register(servicesRoutes, { prefix: '/api/services' });
    await app.register(profileRoutes, { prefix: '/api/profile' });
    await app.register(adminRoutes, { prefix: '/api/admin' });

    // Dev-only: preview of every transactional e-mail in the browser.
    if (env.NODE_ENV !== 'production') {
        const { emailPreviewRoutes } = await import('./shared/email/email.preview.ts');
        await app.register(emailPreviewRoutes, { prefix: '/api/dev/emails' });
    }

    // Health Check — really probes the database and Stripe.
    // 503 when the database is down (the API can't serve anything);
    // 200 + status "degraded" when only Stripe is failing (billing is
    // affected, but documents/clients/services still work).
    app.get('/health', async (_request, reply) => {
        const health = await checkHealth();
        return reply.status(health.status === 'down' ? 503 : 200).send(health);
    });

    return app;
};

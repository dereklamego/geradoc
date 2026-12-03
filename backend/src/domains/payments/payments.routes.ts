import { FastifyInstance } from 'fastify';
import { PaymentService, WebhookEventBusyError } from './payments.service.ts';
import { StripeProvider } from './providers/stripe.provider.ts';

export async function paymentsRoutes(app: FastifyInstance) {
    const stripeProvider = new StripeProvider();
    const paymentService = new PaymentService(stripeProvider);

    // Create Checkout Session
    app.post(
        '/create-checkout-session',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Cria uma sessão de checkout no Stripe',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
                body: {
                    type: 'object',
                    required: ['plan', 'billingCycle'],
                    properties: {
                        plan: { type: 'string' },
                        billingCycle: { type: 'string' },
                    },
                },
            },
        },
        async (request, reply) => {
            const data = request.body as { plan: string; billingCycle: string };
            const userId = (request as any).user.id;
            
            const result = await paymentService.createCheckoutSession(userId, data.plan, data.billingCycle);
            return reply.send(result);
        }
    );

    // Create Customer Portal Session — manage payment methods, invoices, plan
    app.post(
        '/create-portal-session',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Cria uma sessão do Stripe Customer Portal',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const userId = (request as any).user.id;
            const result = await paymentService.createPortalSession(userId);
            return reply.send(result);
        }
    );

    // Get default payment method (brand + last4 + expiry)
    app.get(
        '/method',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Retorna o método de pagamento padrão do usuário',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const userId = (request as any).user.id;
            const result = await paymentService.getPaymentMethod(userId);
            return reply.send(result);
        }
    );

    // Change plan or billing cycle of an existing subscription (upgrade now,
    // downgrade at period end, FREE = cancel at period end).
    app.post(
        '/change-plan',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Troca o plano ou o ciclo da assinatura atual',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
                body: {
                    type: 'object',
                    required: ['plan', 'billingCycle'],
                    properties: {
                        plan: { type: 'string', enum: ['FREE', 'PROFISSIONAL', 'EMPRESARIAL'] },
                        billingCycle: { type: 'string', enum: ['monthly', 'quarterly', 'yearly'] },
                    },
                },
            },
        },
        async (request, reply) => {
            const { plan, billingCycle } = request.body as { plan: string; billingCycle: string };
            const userId = (request as any).user.id;
            return reply.send(await paymentService.changeSubscriptionPlan(userId, plan, billingCycle));
        }
    );

    // Drop a scheduled downgrade of the current subscription
    app.delete(
        '/scheduled-change',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Cancela a troca de plano agendada',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const userId = (request as any).user.id;
            const updated = await paymentService.cancelScheduledChange(userId);
            return reply.send({ plan: updated.plan, scheduledPlan: null, scheduledPlanChangeAt: null });
        }
    );

    // Cancel Subscription
    app.post(
        '/cancel-subscription',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Cancela a assinatura atual ao fim do período',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const userId = (request as any).user.id;
            const result = await paymentService.cancelSubscription(userId);
            return reply.send(result);
        }
    );

    // Undo a cancellation scheduled for the end of the period
    app.post(
        '/resume-subscription',
        {
            preHandler: [app.authenticate],
            schema: {
                description: 'Desfaz o cancelamento agendado da assinatura atual',
                tags: ['payments'],
                security: [{ bearerAuth: [] }],
            },
        },
        async (request, reply) => {
            const userId = (request as any).user.id;
            return reply.send(await paymentService.resumeSubscription(userId));
        }
    );

    // Stripe Webhook (Raw Body Processing in Route via config or global plugin)
    app.post(
        '/webhook',
        {
            config: {
                rawBody: true, // Tells fastify-raw-body to store rawBuffer in request.rawBody
            },
            schema: {
                description: 'Endpoint para o Stripe Webhook',
                tags: ['payments', 'webhook'],
            },
        },
        async (request, reply) => {
            try {
                const signature = request.headers['stripe-signature'];
                if (!signature) {
                    return reply.status(400).send({ error: 'Missing Stripe signature header' });
                }

                // If fastify-raw-body is registered, the raw buffer sits in request.rawBody
                const rawBuffer = (request as any).rawBody;
                if (!rawBuffer) {
                    return reply.status(400).send({ error: 'Raw body missing' });
                }

                const result = await paymentService.handleWebhook(rawBuffer, signature as string);
                return reply.send(result);
            } catch (error: any) {
                app.log.error(error);
                // 409: the same event is being processed by another delivery.
                // Any non-2xx makes Stripe retry the delivery later.
                const status = error instanceof WebhookEventBusyError ? 409 : 400;
                return reply.status(status).send({ error: error.message });
            }
        }
    );
}

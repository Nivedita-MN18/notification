"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationRoutes = notificationRoutes;
const zod_1 = require("zod");
const prometheus_js_1 = require("../metrics/prometheus.js");
const sendNotificationSchema = zod_1.z.object({
    recipient: zod_1.z.string().email('Invalid email address'),
    type: zod_1.z.enum(['EMAIL', 'SMS', 'PUSH']).default('EMAIL'),
    templateId: zod_1.z.string().min(1, 'templateId is required'),
    templateData: zod_1.z.record(zod_1.z.unknown()).default({}),
    priority: zod_1.z.enum(['SECURITY', 'TRANSACTIONAL', 'MARKETING']).default('TRANSACTIONAL'),
    idempotencyKey: zod_1.z.string().optional(),
});
const scheduleNotificationSchema = sendNotificationSchema.extend({
    scheduledFor: zod_1.z.string().datetime('scheduledFor must be an ISO 8601 string'),
});
const preferenceSchema = zod_1.z.object({
    notificationType: zod_1.z.string(),
    channel: zod_1.z.enum(['EMAIL', 'SMS', 'PUSH']).default('EMAIL'),
    enabled: zod_1.z.boolean(),
});
const webhookPayloadSchema = zod_1.z.object({
    notificationId: zod_1.z.string().uuid(),
    event: zod_1.z.enum(['DELIVERED', 'BOUNCED', 'REJECTED', 'FAILED']),
    reason: zod_1.z.string().optional(),
});
async function notificationRoutes(fastify, options) {
    const app = fastify.withTypeProvider();
    const service = options.notificationService;
    const prefService = options.preferenceService;
    const schedService = options.schedulerService;
    // 1. Create Notification
    app.post('/api/v1/notifications', {
        schema: {
            summary: 'Create and dispatch a notification',
            tags: ['Notifications'],
            body: sendNotificationSchema,
        },
    }, async (request, reply) => {
        const notification = await service.createNotification(request.body);
        return reply.status(201).send(notification);
    });
    // 2. Get Notification by ID
    app.get('/api/v1/notifications/:id', {
        schema: {
            summary: 'Get notification by ID',
            tags: ['Notifications'],
            params: zod_1.z.object({ id: zod_1.z.string().uuid() }),
        },
    }, async (request, reply) => {
        const { id } = request.params;
        const notification = await service.getNotificationById(id);
        if (!notification) {
            return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Notification '${id}' not found` });
        }
        return reply.status(200).send(notification);
    });
    // 3. Schedule Notification (Phase 10)
    app.post('/api/v1/notifications/schedule', {
        schema: {
            summary: 'Schedule a notification for future delivery',
            tags: ['Scheduling'],
            body: scheduleNotificationSchema,
        },
    }, async (request, reply) => {
        if (!schedService) {
            return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'SchedulerService not configured' });
        }
        const scheduled = await schedService.scheduleNotification(request.body);
        return reply.status(201).send(scheduled);
    });
    // 4. Cancel Scheduled Notification
    app.delete('/api/v1/notifications/schedule/:id', {
        schema: {
            summary: 'Cancel a scheduled notification',
            tags: ['Scheduling'],
            params: zod_1.z.object({ id: zod_1.z.string().uuid() }),
        },
    }, async (request, reply) => {
        if (!schedService) {
            return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'SchedulerService not configured' });
        }
        const cancelled = await schedService.cancelScheduledNotification(request.params.id);
        if (!cancelled) {
            return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Scheduled notification not found or already processed' });
        }
        return reply.status(200).send(cancelled);
    });
    // 5. User Preferences (Phase 7)
    app.get('/api/v1/users/:userId/preferences', {
        schema: {
            summary: 'Get user notification preferences',
            tags: ['Preferences'],
            params: zod_1.z.object({ userId: zod_1.z.string() }),
        },
    }, async (request, reply) => {
        if (!prefService)
            return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'PreferenceService not configured' });
        const prefs = await prefService.getUserPreferences(request.params.userId);
        return reply.status(200).send(prefs);
    });
    app.put('/api/v1/users/:userId/preferences', {
        schema: {
            summary: 'Set user notification preference',
            tags: ['Preferences'],
            params: zod_1.z.object({ userId: zod_1.z.string() }),
            body: preferenceSchema,
        },
    }, async (request, reply) => {
        if (!prefService)
            return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'PreferenceService not configured' });
        const updated = await prefService.setPreference({
            userId: request.params.userId,
            ...request.body,
        });
        return reply.status(200).send(updated);
    });
    // 6. Provider Webhooks (Phase 8)
    app.post('/api/v1/webhooks/provider', {
        schema: {
            summary: 'Provider Webhook for delivery status updates',
            tags: ['Webhooks'],
            body: webhookPayloadSchema,
        },
    }, async (request, reply) => {
        const { notificationId, event, reason } = request.body;
        const updated = await service.updateDeliveryStatus(notificationId, event, reason);
        if (!updated) {
            return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Notification not found' });
        }
        return reply.status(200).send({ status: 'ok', notification: updated });
    });
    // 7. Prometheus Metrics Endpoint (Phase 11)
    app.get('/metrics', async (_request, reply) => {
        const metrics = await prometheus_js_1.register.metrics();
        return reply.type('text/plain').send(metrics);
    });
    // 8. Healthcheck
    app.get('/health', async (_request, reply) => {
        return reply.status(200).send({ status: 'ok', timestamp: new Date().toISOString() });
    });
}

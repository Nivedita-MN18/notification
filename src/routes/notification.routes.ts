import { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { NotificationService } from '../services/notification.service.js';
import { PreferenceService } from '../services/preference.service.js';
import { SchedulerService } from '../services/scheduler.service.js';
import { register as prometheusRegistry } from '../metrics/prometheus.js';

const sendNotificationSchema = z.object({
  recipient: z.string().email('Invalid email address'),
  type: z.enum(['EMAIL', 'SMS', 'PUSH']).default('EMAIL'),
  templateId: z.string().min(1, 'templateId is required'),
  templateData: z.record(z.unknown()).default({}),
  priority: z.enum(['SECURITY', 'TRANSACTIONAL', 'MARKETING']).default('TRANSACTIONAL'),
  idempotencyKey: z.string().optional(),
});

const scheduleNotificationSchema = sendNotificationSchema.extend({
  scheduledFor: z.string().datetime('scheduledFor must be an ISO 8601 string'),
});

const preferenceSchema = z.object({
  notificationType: z.string(),
  channel: z.enum(['EMAIL', 'SMS', 'PUSH']).default('EMAIL'),
  enabled: z.boolean(),
});

const webhookPayloadSchema = z.object({
  notificationId: z.string().uuid(),
  event: z.enum(['DELIVERED', 'BOUNCED', 'REJECTED', 'FAILED']),
  reason: z.string().optional(),
});

export async function notificationRoutes(
  fastify: FastifyInstance,
  options: {
    notificationService: NotificationService;
    preferenceService?: PreferenceService;
    schedulerService?: SchedulerService;
  }
) {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const service = options.notificationService;
  const prefService = options.preferenceService;
  const schedService = options.schedulerService;

  // 1. Create Notification
  app.post(
    '/api/v1/notifications',
    {
      schema: {
        summary: 'Create and dispatch a notification',
        tags: ['Notifications'],
        body: sendNotificationSchema,
      },
    },
    async (request, reply) => {
      const notification = await service.createNotification(request.body);
      return reply.status(201).send(notification as any);
    }
  );

  // 2. Get Notification by ID
  app.get(
    '/api/v1/notifications/:id',
    {
      schema: {
        summary: 'Get notification by ID',
        tags: ['Notifications'],
        params: z.object({ id: z.string().uuid() }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const notification = await service.getNotificationById(id);
      if (!notification) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Notification '${id}' not found` });
      }
      return reply.status(200).send(notification as any);
    }
  );

  // 3. Schedule Notification (Phase 10)
  app.post(
    '/api/v1/notifications/schedule',
    {
      schema: {
        summary: 'Schedule a notification for future delivery',
        tags: ['Scheduling'],
        body: scheduleNotificationSchema,
      },
    },
    async (request, reply) => {
      if (!schedService) {
        return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'SchedulerService not configured' });
      }
      const scheduled = await schedService.scheduleNotification(request.body);
      return reply.status(201).send(scheduled as any);
    }
  );

  // 4. Cancel Scheduled Notification
  app.delete(
    '/api/v1/notifications/schedule/:id',
    {
      schema: {
        summary: 'Cancel a scheduled notification',
        tags: ['Scheduling'],
        params: z.object({ id: z.string().uuid() }),
      },
    },
    async (request, reply) => {
      if (!schedService) {
        return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'SchedulerService not configured' });
      }
      const cancelled = await schedService.cancelScheduledNotification(request.params.id);
      if (!cancelled) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Scheduled notification not found or already processed' });
      }
      return reply.status(200).send(cancelled as any);
    }
  );

  // 5. User Preferences (Phase 7)
  app.get(
    '/api/v1/users/:userId/preferences',
    {
      schema: {
        summary: 'Get user notification preferences',
        tags: ['Preferences'],
        params: z.object({ userId: z.string() }),
      },
    },
    async (request, reply) => {
      if (!prefService) return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'PreferenceService not configured' });
      const prefs = await prefService.getUserPreferences(request.params.userId);
      return reply.status(200).send(prefs as any);
    }
  );

  app.put(
    '/api/v1/users/:userId/preferences',
    {
      schema: {
        summary: 'Set user notification preference',
        tags: ['Preferences'],
        params: z.object({ userId: z.string() }),
        body: preferenceSchema,
      },
    },
    async (request, reply) => {
      if (!prefService) return reply.status(500).send({ statusCode: 500, error: 'Internal Error', message: 'PreferenceService not configured' });
      const updated = await prefService.setPreference({
        userId: request.params.userId,
        ...request.body,
      });
      return reply.status(200).send(updated as any);
    }
  );

  // 6. Provider Webhooks (Phase 8)
  app.post(
    '/api/v1/webhooks/provider',
    {
      schema: {
        summary: 'Provider Webhook for delivery status updates',
        tags: ['Webhooks'],
        body: webhookPayloadSchema,
      },
    },
    async (request, reply) => {
      const { notificationId, event, reason } = request.body;
      const updated = await service.updateDeliveryStatus(notificationId, event, reason);
      if (!updated) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Notification not found' });
      }
      return reply.status(200).send({ status: 'ok', notification: updated });
    }
  );

  // 7. Prometheus Metrics Endpoint (Phase 11)
  app.get('/metrics', async (_request, reply) => {
    const metrics = await prometheusRegistry.metrics();
    return reply.type('text/plain').send(metrics);
  });

  // 8. Healthcheck
  app.get('/health', async (_request, reply) => {
    return reply.status(200).send({ status: 'ok', timestamp: new Date().toISOString() });
  });
}

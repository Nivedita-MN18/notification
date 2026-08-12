import Fastify from 'fastify';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { notificationRoutes } from './routes/notification.routes.js';
import { TemplateService } from './services/template.service.js';
import { MockEmailProvider } from './services/email.provider.js';
import { NotificationService } from './services/notification.service.js';
import { RabbitMQManager } from './queue/connection.js';
import { NotificationProducer } from './queue/producer.js';
import { RedisManager } from './cache/redis.js';
import { IdempotencyService } from './services/idempotency.service.js';
import { CircuitBreakerProvider } from './services/circuit-breaker.js';
import { PreferenceService } from './services/preference.service.js';
import { SchedulerService } from './services/scheduler.service.js';
import { OutboxPublisher } from './queue/outbox.publisher.js';

export interface BuildAppOptions {
  queueManager?: RabbitMQManager;
  producer?: NotificationProducer;
  redisManager?: RedisManager;
  notificationService?: NotificationService;
  preferenceService?: PreferenceService;
  schedulerService?: SchedulerService;
  outboxPublisher?: OutboxPublisher;
}

export function buildApp(options: BuildAppOptions = {}) {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
      transport:
        process.env.NODE_ENV === 'development'
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'Distributed Notification System API',
        description: 'Production-Grade Distributed Notification System (Phases 1 - 11)',
        version: '11.0.0',
      },
      servers: [{ url: 'http://localhost:3000', description: 'Local Server' }],
    },
  });

  app.register(fastifySwaggerUi, {
    routePrefix: '/documentation',
    uiConfig: { docExpansion: 'list' },
  });

  const templateService = new TemplateService();
  const primaryEmailProvider = new MockEmailProvider();
  const secondaryEmailProvider = new MockEmailProvider();
  
  const redisClient = options.redisManager ? options.redisManager.getClient() : undefined;
  const circuitProvider = new CircuitBreakerProvider(
    primaryEmailProvider,
    secondaryEmailProvider,
    redisClient
  );

  const idempotencyService = new IdempotencyService(redisClient);
  const preferenceService = options.preferenceService || new PreferenceService();
  const producer = options.producer;

  const notificationService =
    options.notificationService ||
    new NotificationService(
      templateService,
      circuitProvider,
      undefined,
      producer,
      idempotencyService,
      preferenceService
    );

  const schedulerService = options.schedulerService || new SchedulerService(notificationService);

  app.register(notificationRoutes, {
    notificationService,
    preferenceService,
    schedulerService,
  });

  return {
    app,
    notificationService,
    preferenceService,
    schedulerService,
    circuitProvider,
    idempotencyService,
    templateService,
    producer,
  };
}

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer, StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import pg from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as schema from '../../src/db/schema.js';
import { TemplateService } from '../../src/services/template.service.js';
import { MockEmailProvider } from '../../src/services/email.provider.js';
import { NotificationService } from '../../src/services/notification.service.js';
import { RabbitMQManager } from '../../src/queue/connection.js';
import { NotificationProducer } from '../../src/queue/producer.js';
import { NotificationWorker } from '../../src/workers/notification.worker.js';
import { buildApp } from '../../src/app.js';

describe('Asynchronous Processing Integration (Testcontainers: Postgres + RabbitMQ)', () => {
  let pgContainer: StartedPostgreSqlContainer;
  let rabbitContainer: StartedRabbitMQContainer;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let queueManager: RabbitMQManager;
  let producer: NotificationProducer;
  let worker: NotificationWorker;
  let notificationService: NotificationService;
  let mockEmailProvider: MockEmailProvider;
  let appInstance: any;

  beforeAll(async () => {
    // 1. Spin up ephemeral Postgres container
    pgContainer = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('async_test_db')
      .withUsername('test_user')
      .withPassword('test_pass')
      .start();

    // 2. Spin up ephemeral RabbitMQ container
    rabbitContainer = await new RabbitMQContainer('rabbitmq:3-management-alpine').start();

    const pgUrl = pgContainer.getConnectionUri();
    const amqpUrl = rabbitContainer.getAmqpUrl();

    // 3. Connect pg pool and run Drizzle migrations
    pool = new pg.Pool({ connectionString: pgUrl });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: './drizzle' });

    // 4. Setup RabbitMQ connection & topology
    queueManager = new RabbitMQManager(amqpUrl);
    await queueManager.connect();
    producer = new NotificationProducer(() => queueManager.getChannel());

    // 5. Instantiate services & worker
    const templateService = new TemplateService();
    mockEmailProvider = new MockEmailProvider();
    notificationService = new NotificationService(templateService, mockEmailProvider, db, producer);

    worker = new NotificationWorker(queueManager, notificationService);
    await worker.start();

    // 6. Build Fastify app
    const { app } = buildApp({ queueManager, producer, notificationService });
    appInstance = app;
    await appInstance.ready();
  }, 120000);

  afterAll(async () => {
    if (appInstance) {
      await appInstance.close();
    }
    if (worker) {
      await worker.stop();
    }
    if (pool) {
      await pool.end();
    }
    if (pgContainer) {
      await pgContainer.stop();
    }
    if (rabbitContainer) {
      await rabbitContainer.stop();
    }
  });

  it('enqueues job via API, returns 201 PENDING immediately, and worker asynchronously delivers it', async () => {
    const response = await appInstance.inject({
      method: 'POST',
      url: '/api/v1/notifications',
      payload: {
        recipient: 'async_test@example.com',
        templateId: 'welcome_email',
        templateData: { name: 'David', userId: 'user_999' },
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.id).toBeDefined();
    expect(body.status).toBe('PENDING');

    const notificationId = body.id;

    // Poll Postgres until worker consumes message and updates status to SENT
    let status = 'PENDING';
    const startTime = Date.now();

    while (status !== 'SENT' && Date.now() - startTime < 10000) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const record = await notificationService.getNotificationById(notificationId);
      if (record) {
        status = record.status;
      }
    }

    expect(status).toBe('SENT');
  });
});

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as schema from '../../src/db/schema.js';
import { TemplateService } from '../../src/services/template.service.js';
import { MockEmailProvider } from '../../src/services/email.provider.js';
import { NotificationService } from '../../src/services/notification.service.js';

describe('Notification Persistence & Status Tracking Integration (Testcontainers)', () => {
  let container: StartedPostgreSqlContainer;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let notificationService: NotificationService;
  let mockEmailProvider: MockEmailProvider;

  beforeAll(async () => {
    // 1. Spin up real ephemeral Postgres container
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('notification_test')
      .withUsername('test_user')
      .withPassword('test_pass')
      .start();

    const connectionString = container.getConnectionUri();

    // 2. Connect pg pool and Drizzle
    pool = new pg.Pool({ connectionString });
    db = drizzle(pool, { schema });

    // 3. Execute migrations on Testcontainers DB
    await migrate(db, { migrationsFolder: './drizzle' });

    // 4. Instantiate services
    const templateService = new TemplateService();
    mockEmailProvider = new MockEmailProvider();
    notificationService = new NotificationService(templateService, mockEmailProvider, db);
  }, 60000);

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
    if (container) {
      await container.stop();
    }
  });

  it('persists notification in database and transitions status to SENT on success', async () => {
    const dto = {
      recipient: 'integration_test@example.com',
      templateId: 'welcome_email',
      templateData: { name: 'Bob', userId: 'user_456' },
    };

    const notification = await notificationService.sendNotification(dto);

    expect(notification.id).toBeDefined();
    expect(notification.recipient).toBe('integration_test@example.com');
    expect(notification.status).toBe('SENT');
    expect(notification.errorReason).toBeNull();

    // Verify record exists in Postgres
    const fetched = await notificationService.getNotificationById(notification.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.status).toBe('SENT');
  });

  it('updates notification status to FAILED when provider fails', async () => {
    mockEmailProvider.setShouldFail(true);

    const dto = {
      recipient: 'failed_test@example.com',
      templateId: 'welcome_email',
      templateData: { name: 'Charlie', userId: 'user_789' },
    };

    const notification = await notificationService.sendNotification(dto);

    expect(notification.status).toBe('FAILED');
    expect(notification.errorReason).toContain('simulated failure');

    // Reset provider mock
    mockEmailProvider.setShouldFail(false);
  });
});

import { eq, sql } from 'drizzle-orm';
import { db as defaultDb } from '../db/index.js';
import { outboxEvents } from '../db/schema.js';
import { NotificationProducer } from './producer.js';

export class OutboxPublisher {
  private isPolling = false;
  private intervalId: NodeJS.Timeout | null = null;

  constructor(
    private producer: NotificationProducer,
    private database = defaultDb
  ) {}

  async processPendingEvents(): Promise<number> {
    if (this.isPolling) {
      return 0;
    }

    this.isPolling = true;
    let processedCount = 0;

    try {
      // Use SQL FOR UPDATE SKIP LOCKED to allow concurrent outbox publishers without contention
      const pendingEvents = await this.database.execute<typeof outboxEvents.$inferSelect>(
        sql`SELECT * FROM outbox_events WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 50 FOR UPDATE SKIP LOCKED`
      );

      const rows = pendingEvents.rows || (pendingEvents as any);

      for (const event of rows) {
        try {
          const payload = event.payload as any;
          await this.producer.publishNotificationJob({
            notificationId: payload.notificationId,
            recipient: payload.recipient,
            templateId: payload.templateId,
            templateData: payload.templateData || {},
            createdAt: payload.createdAt || new Date().toISOString(),
          });

          await this.database
            .update(outboxEvents)
            .set({
              status: 'PUBLISHED',
              processedAt: new Date(),
            })
            .where(eq(outboxEvents.id, event.id));

          processedCount++;
        } catch (err: any) {
          console.error(`[OutboxPublisher] Failed to publish outbox event ${event.id}:`, err);
          await this.database
            .update(outboxEvents)
            .set({
              status: 'FAILED',
              errorReason: err?.message || String(err),
            })
            .where(eq(outboxEvents.id, event.id));
        }
      }
    } finally {
      this.isPolling = false;
    }

    return processedCount;
  }

  startPolling(intervalMs = 1000): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(async () => {
      await this.processPendingEvents();
    }, intervalMs);
  }

  stopPolling(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

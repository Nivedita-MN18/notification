import { eq } from 'drizzle-orm';
import { db as defaultDb } from '../db/index.js';
import { notifications, outboxEvents, Notification } from '../db/schema.js';
import { TemplateService } from './template.service.js';
import { EmailProvider } from './email.provider.js';
import { NotificationProducer } from '../queue/producer.js';
import { IdempotencyService } from './idempotency.service.js';
import { PreferenceService } from './preference.service.js';
import { notificationSentTotal, notificationFailedTotal, notificationDeliveredTotal } from '../metrics/prometheus.js';

export interface CreateNotificationDto {
  recipient: string;
  type?: 'EMAIL' | 'SMS' | 'PUSH';
  templateId: string;
  templateData: Record<string, unknown>;
  priority?: 'SECURITY' | 'TRANSACTIONAL' | 'MARKETING';
  idempotencyKey?: string;
  userId?: string;
}

export class NotificationService {
  constructor(
    private templateService: TemplateService,
    private emailProvider: EmailProvider,
    private database = defaultDb,
    private producer?: NotificationProducer,
    private idempotencyService?: IdempotencyService,
    private preferenceService?: PreferenceService
  ) {}

  async createNotification(dto: CreateNotificationDto): Promise<Notification> {
    const type = dto.type || 'EMAIL';
    const priority = dto.priority || 'TRANSACTIONAL';

    // Phase 4: Idempotency Check
    if (dto.idempotencyKey && this.idempotencyService) {
      const check = await this.idempotencyService.checkAndLock(dto.idempotencyKey);
      if (check.isDuplicate && check.existingNotificationId) {
        const existing = await this.getNotificationById(check.existingNotificationId);
        if (existing) return existing;
      }
    }

    // Phase 3: Transactional Outbox Pattern
    // DB write for notification AND outbox event execute atomically inside single DB transaction
    const inserted = await this.database.transaction(async (tx) => {
      const [notif] = await tx
        .insert(notifications)
        .values({
          recipient: dto.recipient,
          type,
          templateId: dto.templateId,
          templateData: dto.templateData,
          priority,
          idempotencyKey: dto.idempotencyKey,
          status: 'PENDING',
        })
        .returning();

      await tx.insert(outboxEvents).values({
        aggregateType: 'NOTIFICATION',
        aggregateId: notif.id,
        eventType: 'NOTIFICATION_CREATED',
        payload: {
          notificationId: notif.id,
          recipient: notif.recipient,
          type: notif.type,
          templateId: notif.templateId,
          templateData: notif.templateData,
          priority: notif.priority,
          createdAt: notif.createdAt.toISOString(),
        },
        status: 'PENDING',
      });

      return notif;
    });

    // Record idempotency lock
    if (dto.idempotencyKey && this.idempotencyService) {
      await this.idempotencyService.recordSuccess(dto.idempotencyKey, inserted.id);
    }

    // Immediate producer dispatch (fallback to OutboxPublisher if direct publish fails)
    if (this.producer) {
      try {
        await this.producer.publishNotificationJob({
          notificationId: inserted.id,
          recipient: inserted.recipient,
          templateId: inserted.templateId,
          templateData: inserted.templateData as Record<string, unknown>,
          createdAt: inserted.createdAt.toISOString(),
        });
      } catch (err) {
        console.warn('[NotificationService] Direct queue publish failed, OutboxPublisher will retry:', err);
      }
    }

    return inserted;
  }

  async sendNotification(dto: CreateNotificationDto): Promise<Notification> {
    const created = await this.createNotification(dto);
    return this.processNotificationJob(created.id);
  }

  async processNotificationJob(notificationId: string): Promise<Notification> {
    const notification = await this.getNotificationById(notificationId);
    if (!notification) {
      throw new Error(`Notification record with id ${notificationId} not found`);
    }

    // Phase 7: Preference Resolution
    const userId = (notification.templateData as any)?.userId || notification.recipient;
    if (this.preferenceService) {
      const enabled = await this.preferenceService.isNotificationEnabled(
        userId,
        notification.templateId,
        notification.type
      );
      if (!enabled) {
        console.log(`[NotificationService] Notification skipped due to user preference for user ${userId}`);
        const [cancelled] = await this.database
          .update(notifications)
          .set({ status: 'CANCELLED', errorReason: 'Disabled by user preference', updatedAt: new Date() })
          .where(eq(notifications.id, notificationId))
          .returning();
        return cancelled;
      }
    }

    // 1. Update status to PROCESSING
    await this.database
      .update(notifications)
      .set({ status: 'PROCESSING', updatedAt: new Date() })
      .where(eq(notifications.id, notificationId));

    try {
      // 2. Render template
      const rendered = this.templateService.render(
        notification.templateId,
        notification.templateData as Record<string, unknown>
      );

      // 3. Send email
      const result = await this.emailProvider.sendEmail({
        to: notification.recipient,
        subject: rendered.subject,
        body: rendered.body,
      });

      if (!result.success) {
        const [failedRecord] = await this.database
          .update(notifications)
          .set({
            status: 'FAILED',
            errorReason: result.error || 'Unknown provider error',
            updatedAt: new Date(),
          })
          .where(eq(notifications.id, notificationId))
          .returning();

        notificationFailedTotal.inc({ type: notification.type, channel: notification.type, reason: 'provider_error' });
        return failedRecord;
      }

      // 4. Update status to SENT
      const [sentRecord] = await this.database
        .update(notifications)
        .set({
          status: 'SENT',
          updatedAt: new Date(),
        })
        .where(eq(notifications.id, notificationId))
        .returning();

      notificationSentTotal.inc({ type: notification.type, channel: notification.type });
      return sentRecord;
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.database
        .update(notifications)
        .set({
          status: 'FAILED',
          errorReason: errorMessage,
          updatedAt: new Date(),
        })
        .where(eq(notifications.id, notificationId));

      notificationFailedTotal.inc({ type: notification.type, channel: notification.type, reason: 'exception' });
      throw err;
    }
  }

  // Phase 8: Provider Webhooks status sync
  async updateDeliveryStatus(
    notificationId: string,
    status: 'DELIVERED' | 'BOUNCED' | 'REJECTED' | 'FAILED',
    reason?: string
  ): Promise<Notification | null> {
    const [updated] = await this.database
      .update(notifications)
      .set({
        status,
        errorReason: reason || null,
        updatedAt: new Date(),
      })
      .where(eq(notifications.id, notificationId))
      .returning();

    if (updated && status === 'DELIVERED') {
      notificationDeliveredTotal.inc({ type: updated.type, channel: updated.type });
    }

    return updated || null;
  }

  async getNotificationById(id: string): Promise<Notification | null> {
    const [record] = await this.database
      .select()
      .from(notifications)
      .where(eq(notifications.id, id));
    return record || null;
  }
}

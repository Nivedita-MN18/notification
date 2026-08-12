import { eq, lte, and } from 'drizzle-orm';
import { db as defaultDb } from '../db/index.js';
import { scheduledNotifications, ScheduledNotification } from '../db/schema.js';
import { NotificationService } from './notification.service.js';

export interface ScheduleNotificationDto {
  recipient: string;
  type?: 'EMAIL' | 'SMS' | 'PUSH';
  templateId: string;
  templateData: Record<string, unknown>;
  scheduledFor: string | Date;
}

export class SchedulerService {
  private intervalId: NodeJS.Timeout | null = null;

  constructor(
    private notificationService: NotificationService,
    private database = defaultDb
  ) {}

  async scheduleNotification(dto: ScheduleNotificationDto): Promise<ScheduledNotification> {
    const scheduledDate = new Date(dto.scheduledFor);

    const [inserted] = await this.database
      .insert(scheduledNotifications)
      .values({
        recipient: dto.recipient,
        type: dto.type || 'EMAIL',
        templateId: dto.templateId,
        templateData: dto.templateData,
        scheduledFor: scheduledDate,
        status: 'PENDING',
      })
      .returning();

    return inserted;
  }

  async cancelScheduledNotification(id: string): Promise<ScheduledNotification | null> {
    const [updated] = await this.database
      .update(scheduledNotifications)
      .set({
        status: 'CANCELLED',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(scheduledNotifications.id, id),
          eq(scheduledNotifications.status, 'PENDING')
        )
      )
      .returning();

    return updated || null;
  }

  async processDueNotifications(): Promise<number> {
    const now = new Date();
    const dueList = await this.database
      .select()
      .from(scheduledNotifications)
      .where(
        and(
          eq(scheduledNotifications.status, 'PENDING'),
          lte(scheduledNotifications.scheduledFor, now)
        )
      );

    let processedCount = 0;
    for (const item of dueList) {
      try {
        await this.notificationService.createNotification({
          recipient: item.recipient,
          type: item.type as any,
          templateId: item.templateId,
          templateData: item.templateData as Record<string, unknown>,
        });

        await this.database
          .update(scheduledNotifications)
          .set({ status: 'SENT', updatedAt: new Date() })
          .where(eq(scheduledNotifications.id, item.id));

        processedCount++;
      } catch (err) {
        console.error(`[SchedulerService] Failed to process scheduled notification ${item.id}:`, err);
        await this.database
          .update(scheduledNotifications)
          .set({ status: 'FAILED', updatedAt: new Date() })
          .where(eq(scheduledNotifications.id, item.id));
      }
    }

    return processedCount;
  }

  startPolling(intervalMs = 2000): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(async () => {
      await this.processDueNotifications();
    }, intervalMs);
  }

  stopPolling(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

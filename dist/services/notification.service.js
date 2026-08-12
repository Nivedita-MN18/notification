"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const prometheus_js_1 = require("../metrics/prometheus.js");
class NotificationService {
    templateService;
    emailProvider;
    database;
    producer;
    idempotencyService;
    preferenceService;
    constructor(templateService, emailProvider, database = index_js_1.db, producer, idempotencyService, preferenceService) {
        this.templateService = templateService;
        this.emailProvider = emailProvider;
        this.database = database;
        this.producer = producer;
        this.idempotencyService = idempotencyService;
        this.preferenceService = preferenceService;
    }
    async createNotification(dto) {
        const type = dto.type || 'EMAIL';
        const priority = dto.priority || 'TRANSACTIONAL';
        // Phase 4: Idempotency Check
        if (dto.idempotencyKey && this.idempotencyService) {
            const check = await this.idempotencyService.checkAndLock(dto.idempotencyKey);
            if (check.isDuplicate && check.existingNotificationId) {
                const existing = await this.getNotificationById(check.existingNotificationId);
                if (existing)
                    return existing;
            }
        }
        // Phase 3: Transactional Outbox Pattern
        // DB write for notification AND outbox event execute atomically inside single DB transaction
        const inserted = await this.database.transaction(async (tx) => {
            const [notif] = await tx
                .insert(schema_js_1.notifications)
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
            await tx.insert(schema_js_1.outboxEvents).values({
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
                    templateData: inserted.templateData,
                    createdAt: inserted.createdAt.toISOString(),
                });
            }
            catch (err) {
                console.warn('[NotificationService] Direct queue publish failed, OutboxPublisher will retry:', err);
            }
        }
        return inserted;
    }
    async sendNotification(dto) {
        const created = await this.createNotification(dto);
        return this.processNotificationJob(created.id);
    }
    async processNotificationJob(notificationId) {
        const notification = await this.getNotificationById(notificationId);
        if (!notification) {
            throw new Error(`Notification record with id ${notificationId} not found`);
        }
        // Phase 7: Preference Resolution
        const userId = notification.templateData?.userId || notification.recipient;
        if (this.preferenceService) {
            const enabled = await this.preferenceService.isNotificationEnabled(userId, notification.templateId, notification.type);
            if (!enabled) {
                console.log(`[NotificationService] Notification skipped due to user preference for user ${userId}`);
                const [cancelled] = await this.database
                    .update(schema_js_1.notifications)
                    .set({ status: 'CANCELLED', errorReason: 'Disabled by user preference', updatedAt: new Date() })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId))
                    .returning();
                return cancelled;
            }
        }
        // 1. Update status to PROCESSING
        await this.database
            .update(schema_js_1.notifications)
            .set({ status: 'PROCESSING', updatedAt: new Date() })
            .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId));
        try {
            // 2. Render template
            const rendered = this.templateService.render(notification.templateId, notification.templateData);
            // 3. Send email
            const result = await this.emailProvider.sendEmail({
                to: notification.recipient,
                subject: rendered.subject,
                body: rendered.body,
            });
            if (!result.success) {
                const [failedRecord] = await this.database
                    .update(schema_js_1.notifications)
                    .set({
                    status: 'FAILED',
                    errorReason: result.error || 'Unknown provider error',
                    updatedAt: new Date(),
                })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId))
                    .returning();
                prometheus_js_1.notificationFailedTotal.inc({ type: notification.type, channel: notification.type, reason: 'provider_error' });
                return failedRecord;
            }
            // 4. Update status to SENT
            const [sentRecord] = await this.database
                .update(schema_js_1.notifications)
                .set({
                status: 'SENT',
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId))
                .returning();
            prometheus_js_1.notificationSentTotal.inc({ type: notification.type, channel: notification.type });
            return sentRecord;
        }
        catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            await this.database
                .update(schema_js_1.notifications)
                .set({
                status: 'FAILED',
                errorReason: errorMessage,
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId));
            prometheus_js_1.notificationFailedTotal.inc({ type: notification.type, channel: notification.type, reason: 'exception' });
            throw err;
        }
    }
    // Phase 8: Provider Webhooks status sync
    async updateDeliveryStatus(notificationId, status, reason) {
        const [updated] = await this.database
            .update(schema_js_1.notifications)
            .set({
            status,
            errorReason: reason || null,
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, notificationId))
            .returning();
        if (updated && status === 'DELIVERED') {
            prometheus_js_1.notificationDeliveredTotal.inc({ type: updated.type, channel: updated.type });
        }
        return updated || null;
    }
    async getNotificationById(id) {
        const [record] = await this.database
            .select()
            .from(schema_js_1.notifications)
            .where((0, drizzle_orm_1.eq)(schema_js_1.notifications.id, id));
        return record || null;
    }
}
exports.NotificationService = NotificationService;

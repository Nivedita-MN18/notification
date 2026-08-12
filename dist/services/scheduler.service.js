"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SchedulerService = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
class SchedulerService {
    notificationService;
    database;
    intervalId = null;
    constructor(notificationService, database = index_js_1.db) {
        this.notificationService = notificationService;
        this.database = database;
    }
    async scheduleNotification(dto) {
        const scheduledDate = new Date(dto.scheduledFor);
        const [inserted] = await this.database
            .insert(schema_js_1.scheduledNotifications)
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
    async cancelScheduledNotification(id) {
        const [updated] = await this.database
            .update(schema_js_1.scheduledNotifications)
            .set({
            status: 'CANCELLED',
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.scheduledNotifications.id, id), (0, drizzle_orm_1.eq)(schema_js_1.scheduledNotifications.status, 'PENDING')))
            .returning();
        return updated || null;
    }
    async processDueNotifications() {
        const now = new Date();
        const dueList = await this.database
            .select()
            .from(schema_js_1.scheduledNotifications)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.scheduledNotifications.status, 'PENDING'), (0, drizzle_orm_1.lte)(schema_js_1.scheduledNotifications.scheduledFor, now)));
        let processedCount = 0;
        for (const item of dueList) {
            try {
                await this.notificationService.createNotification({
                    recipient: item.recipient,
                    type: item.type,
                    templateId: item.templateId,
                    templateData: item.templateData,
                });
                await this.database
                    .update(schema_js_1.scheduledNotifications)
                    .set({ status: 'SENT', updatedAt: new Date() })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.scheduledNotifications.id, item.id));
                processedCount++;
            }
            catch (err) {
                console.error(`[SchedulerService] Failed to process scheduled notification ${item.id}:`, err);
                await this.database
                    .update(schema_js_1.scheduledNotifications)
                    .set({ status: 'FAILED', updatedAt: new Date() })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.scheduledNotifications.id, item.id));
            }
        }
        return processedCount;
    }
    startPolling(intervalMs = 2000) {
        if (this.intervalId)
            return;
        this.intervalId = setInterval(async () => {
            await this.processDueNotifications();
        }, intervalMs);
    }
    stopPolling() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }
}
exports.SchedulerService = SchedulerService;

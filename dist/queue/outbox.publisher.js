"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OutboxPublisher = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
class OutboxPublisher {
    producer;
    database;
    isPolling = false;
    intervalId = null;
    constructor(producer, database = index_js_1.db) {
        this.producer = producer;
        this.database = database;
    }
    async processPendingEvents() {
        if (this.isPolling) {
            return 0;
        }
        this.isPolling = true;
        let processedCount = 0;
        try {
            // Use SQL FOR UPDATE SKIP LOCKED to allow concurrent outbox publishers without contention
            const pendingEvents = await this.database.execute((0, drizzle_orm_1.sql) `SELECT * FROM outbox_events WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT 50 FOR UPDATE SKIP LOCKED`);
            const rows = pendingEvents.rows || pendingEvents;
            for (const event of rows) {
                try {
                    const payload = event.payload;
                    await this.producer.publishNotificationJob({
                        notificationId: payload.notificationId,
                        recipient: payload.recipient,
                        templateId: payload.templateId,
                        templateData: payload.templateData || {},
                        createdAt: payload.createdAt || new Date().toISOString(),
                    });
                    await this.database
                        .update(schema_js_1.outboxEvents)
                        .set({
                        status: 'PUBLISHED',
                        processedAt: new Date(),
                    })
                        .where((0, drizzle_orm_1.eq)(schema_js_1.outboxEvents.id, event.id));
                    processedCount++;
                }
                catch (err) {
                    console.error(`[OutboxPublisher] Failed to publish outbox event ${event.id}:`, err);
                    await this.database
                        .update(schema_js_1.outboxEvents)
                        .set({
                        status: 'FAILED',
                        errorReason: err?.message || String(err),
                    })
                        .where((0, drizzle_orm_1.eq)(schema_js_1.outboxEvents.id, event.id));
                }
            }
        }
        finally {
            this.isPolling = false;
        }
        return processedCount;
    }
    startPolling(intervalMs = 1000) {
        if (this.intervalId)
            return;
        this.intervalId = setInterval(async () => {
            await this.processPendingEvents();
        }, intervalMs);
    }
    stopPolling() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }
}
exports.OutboxPublisher = OutboxPublisher;

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deadLetterEvents = exports.scheduledNotifications = exports.userPreferences = exports.outboxEvents = exports.notifications = exports.priorityEnum = exports.outboxStatusEnum = exports.notificationStatusEnum = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
exports.notificationStatusEnum = (0, pg_core_1.pgEnum)('notification_status', [
    'PENDING',
    'PROCESSING',
    'SENT',
    'DELIVERED',
    'FAILED',
    'BOUNCED',
    'REJECTED',
    'CANCELLED',
]);
exports.outboxStatusEnum = (0, pg_core_1.pgEnum)('outbox_status', ['PENDING', 'PUBLISHED', 'FAILED']);
exports.priorityEnum = (0, pg_core_1.pgEnum)('notification_priority', ['SECURITY', 'TRANSACTIONAL', 'MARKETING']);
// Notifications Table
exports.notifications = (0, pg_core_1.pgTable)('notifications', {
    id: (0, pg_core_1.uuid)('id').defaultRandom().primaryKey(),
    recipient: (0, pg_core_1.varchar)('recipient', { length: 255 }).notNull(),
    type: (0, pg_core_1.varchar)('type', { length: 50 }).notNull().default('EMAIL'),
    templateId: (0, pg_core_1.varchar)('template_id', { length: 100 }).notNull(),
    templateData: (0, pg_core_1.jsonb)('template_data').$type().notNull().default({}),
    status: (0, exports.notificationStatusEnum)('status').notNull().default('PENDING'),
    priority: (0, exports.priorityEnum)('priority').notNull().default('TRANSACTIONAL'),
    idempotencyKey: (0, pg_core_1.varchar)('idempotency_key', { length: 255 }),
    errorReason: (0, pg_core_1.text)('error_reason'),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => {
    return [
        (0, pg_core_1.uniqueIndex)('idempotency_key_idx').on(table.idempotencyKey),
    ];
});
// Outbox Events Table (Phase 3: Transactional Outbox)
exports.outboxEvents = (0, pg_core_1.pgTable)('outbox_events', {
    id: (0, pg_core_1.uuid)('id').defaultRandom().primaryKey(),
    aggregateType: (0, pg_core_1.varchar)('aggregate_type', { length: 50 }).notNull().default('NOTIFICATION'),
    aggregateId: (0, pg_core_1.uuid)('aggregate_id').notNull(),
    eventType: (0, pg_core_1.varchar)('event_type', { length: 100 }).notNull(),
    payload: (0, pg_core_1.jsonb)('payload').$type().notNull(),
    status: (0, exports.outboxStatusEnum)('status').notNull().default('PENDING'),
    errorReason: (0, pg_core_1.text)('error_reason'),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: (0, pg_core_1.timestamp)('processed_at', { withTimezone: true }),
});
// User Preferences Table (Phase 7: User Preferences)
exports.userPreferences = (0, pg_core_1.pgTable)('user_preferences', {
    id: (0, pg_core_1.uuid)('id').defaultRandom().primaryKey(),
    userId: (0, pg_core_1.varchar)('user_id', { length: 255 }).notNull(),
    notificationType: (0, pg_core_1.varchar)('notification_type', { length: 100 }).notNull(),
    channel: (0, pg_core_1.varchar)('channel', { length: 50 }).notNull().default('EMAIL'),
    enabled: (0, pg_core_1.boolean)('enabled').notNull().default(true),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
    (0, pg_core_1.uniqueIndex)('user_pref_idx').on(table.userId, table.notificationType, table.channel),
]);
// Scheduled Notifications Table (Phase 10: Scheduling)
exports.scheduledNotifications = (0, pg_core_1.pgTable)('scheduled_notifications', {
    id: (0, pg_core_1.uuid)('id').defaultRandom().primaryKey(),
    recipient: (0, pg_core_1.varchar)('recipient', { length: 255 }).notNull(),
    type: (0, pg_core_1.varchar)('type', { length: 50 }).notNull().default('EMAIL'),
    templateId: (0, pg_core_1.varchar)('template_id', { length: 100 }).notNull(),
    templateData: (0, pg_core_1.jsonb)('template_data').$type().notNull().default({}),
    priority: (0, exports.priorityEnum)('priority').notNull().default('TRANSACTIONAL'),
    scheduledFor: (0, pg_core_1.timestamp)('scheduled_for', { withTimezone: true }).notNull(),
    status: (0, exports.notificationStatusEnum)('status').notNull().default('PENDING'),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
// Dead-Letter Events Table (Phase 5: DLQ)
exports.deadLetterEvents = (0, pg_core_1.pgTable)('dead_letter_events', {
    id: (0, pg_core_1.uuid)('id').defaultRandom().primaryKey(),
    notificationId: (0, pg_core_1.uuid)('notification_id').notNull(),
    payload: (0, pg_core_1.jsonb)('payload').$type().notNull(),
    reason: (0, pg_core_1.text)('reason').notNull(),
    retryCount: (0, pg_core_1.integer)('retry_count').notNull().default(0),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).notNull().defaultNow(),
});

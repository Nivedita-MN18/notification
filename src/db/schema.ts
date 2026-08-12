import { pgTable, uuid, varchar, text, jsonb, pgEnum, timestamp, boolean, integer, uniqueIndex } from 'drizzle-orm/pg-core';

export const notificationStatusEnum = pgEnum('notification_status', [
  'PENDING',
  'PROCESSING',
  'SENT',
  'DELIVERED',
  'FAILED',
  'BOUNCED',
  'REJECTED',
  'CANCELLED',
]);

export const outboxStatusEnum = pgEnum('outbox_status', ['PENDING', 'PUBLISHED', 'FAILED']);
export const priorityEnum = pgEnum('notification_priority', ['SECURITY', 'TRANSACTIONAL', 'MARKETING']);

// Notifications Table
export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  recipient: varchar('recipient', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull().default('EMAIL'),
  templateId: varchar('template_id', { length: 100 }).notNull(),
  templateData: jsonb('template_data').$type<Record<string, unknown>>().notNull().default({}),
  status: notificationStatusEnum('status').notNull().default('PENDING'),
  priority: priorityEnum('priority').notNull().default('TRANSACTIONAL'),
  idempotencyKey: varchar('idempotency_key', { length: 255 }),
  errorReason: text('error_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => {
  return [
    uniqueIndex('idempotency_key_idx').on(table.idempotencyKey),
  ];
});

// Outbox Events Table (Phase 3: Transactional Outbox)
export const outboxEvents = pgTable('outbox_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  aggregateType: varchar('aggregate_type', { length: 50 }).notNull().default('NOTIFICATION'),
  aggregateId: uuid('aggregate_id').notNull(),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  status: outboxStatusEnum('status').notNull().default('PENDING'),
  errorReason: text('error_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
});

// User Preferences Table (Phase 7: User Preferences)
export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: varchar('user_id', { length: 255 }).notNull(),
  notificationType: varchar('notification_type', { length: 100 }).notNull(),
  channel: varchar('channel', { length: 50 }).notNull().default('EMAIL'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('user_pref_idx').on(table.userId, table.notificationType, table.channel),
]);

// Scheduled Notifications Table (Phase 10: Scheduling)
export const scheduledNotifications = pgTable('scheduled_notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  recipient: varchar('recipient', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull().default('EMAIL'),
  templateId: varchar('template_id', { length: 100 }).notNull(),
  templateData: jsonb('template_data').$type<Record<string, unknown>>().notNull().default({}),
  priority: priorityEnum('priority').notNull().default('TRANSACTIONAL'),
  scheduledFor: timestamp('scheduled_for', { withTimezone: true }).notNull(),
  status: notificationStatusEnum('status').notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Dead-Letter Events Table (Phase 5: DLQ)
export const deadLetterEvents = pgTable('dead_letter_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  notificationId: uuid('notification_id').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  reason: text('reason').notNull(),
  retryCount: integer('retry_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
export type OutboxEvent = typeof outboxEvents.$inferSelect;
export type UserPreference = typeof userPreferences.$inferSelect;
export type ScheduledNotification = typeof scheduledNotifications.$inferSelect;
export type DeadLetterEvent = typeof deadLetterEvents.$inferSelect;

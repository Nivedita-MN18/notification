CREATE TYPE "public"."outbox_status" AS ENUM('PENDING', 'PUBLISHED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."notification_priority" AS ENUM('SECURITY', 'TRANSACTIONAL', 'MARKETING');--> statement-breakpoint
ALTER TYPE "public"."notification_status" ADD VALUE 'DELIVERED' BEFORE 'FAILED';--> statement-breakpoint
ALTER TYPE "public"."notification_status" ADD VALUE 'BOUNCED';--> statement-breakpoint
ALTER TYPE "public"."notification_status" ADD VALUE 'REJECTED';--> statement-breakpoint
ALTER TYPE "public"."notification_status" ADD VALUE 'CANCELLED';--> statement-breakpoint
CREATE TABLE "dead_letter_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"reason" text NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aggregate_type" varchar(50) DEFAULT 'NOTIFICATION' NOT NULL,
	"aggregate_id" uuid NOT NULL,
	"event_type" varchar(100) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "outbox_status" DEFAULT 'PENDING' NOT NULL,
	"error_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "scheduled_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient" varchar(255) NOT NULL,
	"type" varchar(50) DEFAULT 'EMAIL' NOT NULL,
	"template_id" varchar(100) NOT NULL,
	"template_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"priority" "notification_priority" DEFAULT 'TRANSACTIONAL' NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"status" "notification_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar(255) NOT NULL,
	"notification_type" varchar(100) NOT NULL,
	"channel" varchar(50) DEFAULT 'EMAIL' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "priority" "notification_priority" DEFAULT 'TRANSACTIONAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "idempotency_key" varchar(255);--> statement-breakpoint
CREATE UNIQUE INDEX "user_pref_idx" ON "user_preferences" USING btree ("user_id","notification_type","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_key_idx" ON "notifications" USING btree ("idempotency_key");
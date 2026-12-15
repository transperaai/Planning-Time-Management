CREATE TABLE "ritual" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"week_start" timestamp with time zone NOT NULL,
	"step" text DEFAULT 'inbox' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "ritual_weekday" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "ritual_time" text DEFAULT '16:30' NOT NULL;--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "ritual_event_id" text;--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "ritual_event_start" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "ritual_owner_week_idx" ON "ritual" USING btree ("owner_id","week_start");
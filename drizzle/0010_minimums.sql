CREATE TABLE "protected_block" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"kind" text NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"end" timestamp with time zone NOT NULL,
	"calendar_event_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "play_minimum_minutes" integer DEFAULT 180 NOT NULL;--> statement-breakpoint
ALTER TABLE "capacity_settings" ADD COLUMN "faith_minimum_minutes" integer DEFAULT 90 NOT NULL;--> statement-breakpoint
CREATE INDEX "protected_block_owner_start_idx" ON "protected_block" USING btree ("owner_id","start");
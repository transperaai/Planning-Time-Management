CREATE TABLE "demo_calendar" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"state" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_notice" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"task_id" text,
	"task_title" text NOT NULL,
	"kind" text NOT NULL,
	"wall_label" text,
	"override_kind" text,
	"start" timestamp with time zone,
	"end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "calendar_settings" ADD COLUMN "planned_sync_token" text;--> statement-breakpoint
ALTER TABLE "sync_notice" ADD CONSTRAINT "sync_notice_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sync_notice_owner_idx" ON "sync_notice" USING btree ("owner_id","resolved_at");
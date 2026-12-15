CREATE TABLE "calendar_settings" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"planned_calendar_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "override" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"task_id" text,
	"task_title" text NOT NULL,
	"kind" text NOT NULL,
	"wall_label" text NOT NULL,
	"reason" text NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"end" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheduled_block" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"task_id" text NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"end" timestamp with time zone NOT NULL,
	"calendar_event_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduled_block_task_id_unique" UNIQUE("task_id")
);
--> statement-breakpoint
ALTER TABLE "override" ADD CONSTRAINT "override_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_block" ADD CONSTRAINT "scheduled_block_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "override_owner_start_idx" ON "override" USING btree ("owner_id","start");--> statement-breakpoint
CREATE INDEX "scheduled_block_owner_start_idx" ON "scheduled_block" USING btree ("owner_id","start");
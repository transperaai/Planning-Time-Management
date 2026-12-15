CREATE TABLE "capacity_settings" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"buffer_percent" integer DEFAULT 150 NOT NULL,
	"focus_minutes_per_day" integer DEFAULT 300 NOT NULL,
	"weekly_buffer_percent" integer DEFAULT 10 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

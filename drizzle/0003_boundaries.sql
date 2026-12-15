CREATE TABLE "boundaries" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL,
	"wake" text NOT NULL,
	"work_start" text NOT NULL,
	"work_end" text NOT NULL,
	"screens_off" text NOT NULL,
	"sleep" text NOT NULL,
	"work_days" integer[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

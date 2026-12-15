CREATE TABLE "capacity_decision" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"task_id" text,
	"task_title" text NOT NULL,
	"kind" text NOT NULL,
	"need_minutes" integer NOT NULL,
	"free_minutes" integer NOT NULL,
	"detail" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "capacity_decision" ADD CONSTRAINT "capacity_decision_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capacity_decision_owner_idx" ON "capacity_decision" USING btree ("owner_id","created_at");
CREATE TABLE "sps_cm_task_task_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'evidence' NOT NULL,
	"task_id" uuid NOT NULL,
	"task_to_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_task_event" ADD CONSTRAINT "sps_cm_task_task_event_task_id_sps_cm_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."sps_cm_task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_task_event" ADD CONSTRAINT "sps_cm_task_task_event_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;
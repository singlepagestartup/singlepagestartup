CREATE TABLE "sps_cm_task_stage_event_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'work-request' NOT NULL,
	"source_task_to_stage_id" uuid NOT NULL,
	"target_task_to_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_stage_event_link" ADD CONSTRAINT "sps_cm_task_stage_event_link_source_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("source_task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_stage_event_link" ADD CONSTRAINT "sps_cm_task_stage_event_link_target_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("target_task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;
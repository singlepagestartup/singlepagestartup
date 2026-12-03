CREATE TABLE "sps_rc_subject_task_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'actor' NOT NULL,
	"subject_id" uuid NOT NULL,
	"crm_module_task_to_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_subject_task_event" ADD CONSTRAINT "sps_rc_subject_task_event_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_task_event" ADD CONSTRAINT "sps_rc_subject_task_event_crm_module_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("crm_module_task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;
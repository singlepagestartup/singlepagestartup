CREATE TABLE "sps_sl_message_task_stage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'source' NOT NULL,
	"message_id" uuid NOT NULL,
	"crm_module_task_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_sl_message_task_stage" ADD CONSTRAINT "sps_sl_message_task_stage_message_id_sl_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."sl_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_sl_message_task_stage" ADD CONSTRAINT "sps_sl_message_task_stage_crm_module_task_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("crm_module_task_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;
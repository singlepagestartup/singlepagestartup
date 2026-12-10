CREATE TABLE "sps_cm_task_event_order_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'evidence' NOT NULL,
	"task_stage_id" uuid NOT NULL,
	"order_file_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_order_file" ADD CONSTRAINT "sps_cm_task_event_order_file_task_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_order_file" ADD CONSTRAINT "sps_cm_task_event_order_file_order_file_id_sps_ee_os_to_fe_se_me_fs_b06_id_fk" FOREIGN KEY ("order_file_id") REFERENCES "public"."sps_ee_os_to_fe_se_me_fs_b06"("id") ON DELETE restrict ON UPDATE no action;
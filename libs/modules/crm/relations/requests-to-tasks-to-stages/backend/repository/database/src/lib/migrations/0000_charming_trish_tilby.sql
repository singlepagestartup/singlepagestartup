CREATE TABLE "sps_cm_request_task_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'cause' NOT NULL,
	"request_id" uuid NOT NULL,
	"task_to_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_request_task_event" ADD CONSTRAINT "sps_cm_request_task_event_request_id_sps_cm_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."sps_cm_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_request_task_event" ADD CONSTRAINT "sps_cm_request_task_event_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;
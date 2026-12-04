CREATE TABLE "sps_rc_execution_task_stage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"execution_id" uuid NOT NULL,
	"crm_task_stage_event_id" uuid,
	"crm_task_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_execution_task_stage" ADD CONSTRAINT "rc_execution_task_stage_execution_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."sps_rc_execution"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_execution_task_stage" ADD CONSTRAINT "rc_execution_task_stage_event_fk" FOREIGN KEY ("crm_task_stage_event_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_execution_task_stage" ADD CONSTRAINT "rc_execution_task_stage_stage_fk" FOREIGN KEY ("crm_task_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_execution_stage_pair" ON "sps_rc_execution_task_stage" USING btree ("execution_id","crm_task_stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rc_execution_origin_stage" ON "sps_rc_execution_task_stage" USING btree ("execution_id") WHERE "sps_rc_execution_task_stage"."crm_task_stage_event_id" is not null;--> statement-breakpoint
CREATE INDEX "rc_task_stage_executions" ON "sps_rc_execution_task_stage" USING btree ("crm_task_stage_id");--> statement-breakpoint
CREATE INDEX "rc_task_stage_event_executions" ON "sps_rc_execution_task_stage" USING btree ("crm_task_stage_event_id");
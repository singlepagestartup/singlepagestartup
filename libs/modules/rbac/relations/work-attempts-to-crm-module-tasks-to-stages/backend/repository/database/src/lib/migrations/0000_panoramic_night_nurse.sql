CREATE TABLE "sps_rc_work_attempt_task_stage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"work_attempt_id" uuid NOT NULL,
	"crm_task_stage_event_id" uuid,
	"crm_task_stage_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_work_attempt_task_stage" ADD CONSTRAINT "sps_rc_work_attempt_task_stage_work_attempt_id_sps_rc_work_attempt_id_fk" FOREIGN KEY ("work_attempt_id") REFERENCES "public"."sps_rc_work_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_work_attempt_task_stage" ADD CONSTRAINT "sps_rc_work_attempt_task_stage_crm_task_stage_event_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("crm_task_stage_event_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_work_attempt_task_stage" ADD CONSTRAINT "sps_rc_work_attempt_task_stage_crm_task_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("crm_task_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_work_attempt_stage_pair" ON "sps_rc_work_attempt_task_stage" USING btree ("work_attempt_id","crm_task_stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rc_work_attempt_origin_stage" ON "sps_rc_work_attempt_task_stage" USING btree ("work_attempt_id") WHERE "sps_rc_work_attempt_task_stage"."crm_task_stage_event_id" is not null;--> statement-breakpoint
CREATE INDEX "rc_task_stage_work_attempts" ON "sps_rc_work_attempt_task_stage" USING btree ("crm_task_stage_id");--> statement-breakpoint
CREATE INDEX "rc_task_stage_event_attempts" ON "sps_rc_work_attempt_task_stage" USING btree ("crm_task_stage_event_id");
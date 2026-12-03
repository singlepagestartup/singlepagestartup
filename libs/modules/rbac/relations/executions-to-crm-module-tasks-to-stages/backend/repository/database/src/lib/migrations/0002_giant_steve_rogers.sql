ALTER TABLE "sps_rc_execution_task_stage" DROP CONSTRAINT "rc_execution_task_stage_event_fk";
--> statement-breakpoint
DROP INDEX "rc_task_stage_event_executions";--> statement-breakpoint
ALTER TABLE "sps_rc_execution_task_stage" DROP COLUMN "crm_task_stage_event_id";
DROP INDEX "rc_task_paused_human";--> statement-breakpoint
DROP INDEX "rc_task_subject_role";--> statement-breakpoint
CREATE UNIQUE INDEX "rc_task_participant" ON "rc_subject_to_crm_task" USING btree ("crm_task_id","subject_id") WHERE "rc_subject_to_crm_task"."variant" in ('default', 'active');--> statement-breakpoint
CREATE UNIQUE INDEX "rc_task_subject_role" ON "rc_subject_to_crm_task" USING btree ("crm_task_id","variant") WHERE "rc_subject_to_crm_task"."variant" in ('customer', 'opened-by', 'active');
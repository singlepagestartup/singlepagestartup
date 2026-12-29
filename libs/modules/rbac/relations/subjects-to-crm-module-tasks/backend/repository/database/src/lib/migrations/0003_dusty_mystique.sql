DROP INDEX "rc_task_subject_role";--> statement-breakpoint
DROP INDEX "rc_task_participant";--> statement-breakpoint
ALTER TABLE "rc_subject_to_crm_task" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_task_subject_role" ON "rc_subject_to_crm_task" USING btree ("crm_task_id","variant") WHERE "rc_subject_to_crm_task"."variant" in ('customer', 'opened-by', 'active') AND "rc_subject_to_crm_task"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_task_participant" ON "rc_subject_to_crm_task" USING btree ("crm_task_id","subject_id") WHERE "rc_subject_to_crm_task"."variant" in ('default', 'active') AND "rc_subject_to_crm_task"."deleted_at" IS NULL;
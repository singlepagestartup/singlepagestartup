DROP INDEX "cm_tasks_to_stages_state";--> statement-breakpoint
DROP INDEX "cm_tasks_to_stages_current";--> statement-breakpoint
ALTER TABLE "sps_cm_tasks_to_stages" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_tasks_to_stages_state" ON "sps_cm_tasks_to_stages" USING btree ("task_id","stage_id") WHERE "sps_cm_tasks_to_stages"."variant" <> 'history' AND "sps_cm_tasks_to_stages"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_tasks_to_stages_current" ON "sps_cm_tasks_to_stages" USING btree ("task_id") WHERE "sps_cm_tasks_to_stages"."variant" = 'current' AND "sps_cm_tasks_to_stages"."deleted_at" IS NULL;
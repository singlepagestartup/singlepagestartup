DROP INDEX "cm_funnels_to_tasks_pair";--> statement-breakpoint
DROP INDEX "cm_funnels_to_tasks_primary";--> statement-breakpoint
ALTER TABLE "sps_cm_funnels_to_tasks" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_funnels_to_tasks_pair" ON "sps_cm_funnels_to_tasks" USING btree ("funnel_id","task_id") WHERE "sps_cm_funnels_to_tasks"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_funnels_to_tasks_primary" ON "sps_cm_funnels_to_tasks" USING btree ("task_id") WHERE "sps_cm_funnels_to_tasks"."variant" = 'primary' AND "sps_cm_funnels_to_tasks"."deleted_at" IS NULL;
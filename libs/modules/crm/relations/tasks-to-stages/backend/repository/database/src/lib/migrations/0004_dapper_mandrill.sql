ALTER TABLE "sps_cm_tasks_to_stages" RENAME COLUMN "cause_id" TO "external_cause";--> statement-breakpoint
ALTER TABLE "sps_cm_tasks_to_stages" DROP COLUMN "actor_id";
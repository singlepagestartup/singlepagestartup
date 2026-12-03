DROP INDEX "cm_transaction_task_budget";--> statement-breakpoint
CREATE INDEX "cm_transaction_task_budget" ON "sps_cm_task_transaction" USING btree ("task_id");--> statement-breakpoint
ALTER TABLE "sps_cm_task_transaction" DROP COLUMN "stage_id";
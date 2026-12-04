DROP INDEX "cm_transaction_task_budget";--> statement-breakpoint
ALTER TABLE "sps_cm_task_transaction" ADD CONSTRAINT "sps_cm_task_transaction_task_id_sps_cm_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."sps_cm_task"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cm_transaction_task_budget" ON "sps_cm_task_transaction" USING btree ("task_id","stage_id");--> statement-breakpoint
ALTER TABLE "sps_cm_task_transaction" DROP COLUMN "event_id";
ALTER TABLE "sps_cm_task_transaction" DROP CONSTRAINT "sps_cm_task_transaction_transaction_id_unique";--> statement-breakpoint
ALTER TABLE "sps_cm_task_transaction" ADD COLUMN "variant" text DEFAULT 'work' NOT NULL;--> statement-breakpoint
CREATE INDEX "cm_task_transaction" ON "sps_cm_task_transaction" USING btree ("transaction_id");
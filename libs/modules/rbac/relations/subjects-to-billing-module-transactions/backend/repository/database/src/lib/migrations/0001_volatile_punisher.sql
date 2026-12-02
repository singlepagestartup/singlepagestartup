DROP INDEX "rc_work_transaction_key";--> statement-breakpoint
CREATE INDEX "rc_work_operation_key" ON "sps_rc_subject_transaction" USING btree ("operation_key");--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" DROP COLUMN "sender_id";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" DROP COLUMN "recipient_id";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" DROP COLUMN "advance_recipient_id";
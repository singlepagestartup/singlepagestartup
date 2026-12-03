ALTER TABLE "sps_rc_subject_transaction" RENAME COLUMN "actor_id" TO "subject_id";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" ALTER COLUMN "operation_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" ADD CONSTRAINT "sps_rc_subject_transaction_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" DROP COLUMN "settlement_provider_subject_id";
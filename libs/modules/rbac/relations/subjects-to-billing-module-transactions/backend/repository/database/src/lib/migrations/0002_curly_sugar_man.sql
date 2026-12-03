ALTER TABLE "sps_rc_subject_transaction" DROP CONSTRAINT "sps_rc_subject_transaction_transaction_id_unique";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" ADD COLUMN "variant" text DEFAULT 'work' NOT NULL;--> statement-breakpoint
CREATE INDEX "rc_transaction_subjects" ON "sps_rc_subject_transaction" USING btree ("transaction_id","variant");
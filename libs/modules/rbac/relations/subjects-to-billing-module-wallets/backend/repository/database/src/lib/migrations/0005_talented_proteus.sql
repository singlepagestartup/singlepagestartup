DROP INDEX "sps_rc_default_wallet_owner";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_wallet" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_default_wallet_owner" ON "sps_rc_subject_wallet" USING btree ("subject_id") WHERE "sps_rc_subject_wallet"."variant" = 'default' AND "sps_rc_subject_wallet"."deleted_at" IS NULL;
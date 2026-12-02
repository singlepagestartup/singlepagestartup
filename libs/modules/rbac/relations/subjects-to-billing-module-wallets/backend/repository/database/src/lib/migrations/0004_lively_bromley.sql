ALTER TABLE "sps_rc_subject_wallet" DROP CONSTRAINT "sps_rc_subject_wallet_subject_id_sps_rc_subject_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_rc_subject_wallet" ADD CONSTRAINT "sps_rc_subject_wallet_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE restrict ON UPDATE no action;
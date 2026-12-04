ALTER TABLE "rc_ss_to_ee_me_ss_htr" DROP CONSTRAINT "rc_store_assistant_customer";--> statement-breakpoint
ALTER TABLE "rc_ss_to_ee_me_ss_htr" DROP CONSTRAINT "rc_ss_to_ee_me_ss_htr_customer_subject_id_sps_rc_subject_id_fk";
--> statement-breakpoint
DROP INDEX "rc_store_customer_assistant";--> statement-breakpoint
ALTER TABLE "rc_ss_to_ee_me_ss_htr" DROP COLUMN "customer_subject_id";
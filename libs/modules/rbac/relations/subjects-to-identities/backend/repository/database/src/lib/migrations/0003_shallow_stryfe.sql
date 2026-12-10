ALTER TABLE "sps_rc_ss_to_is_h58" DROP CONSTRAINT "sps_rc_identity_connection_fields";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP CONSTRAINT "sps_rc_identity_assignment_fields";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP CONSTRAINT "sps_rc_ss_to_is_h58_store_id_sps_ee_store_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP CONSTRAINT "sps_rc_ss_to_is_h58_owner_id_sps_rc_subject_id_fk";
--> statement-breakpoint
DROP INDEX "sps_rc_provider_assistant_capability";--> statement-breakpoint
DROP INDEX "sps_rc_provider_default_capability";--> statement-breakpoint
DROP INDEX "sps_rc_identity_principal";--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_identity_principal" ON "sps_rc_ss_to_is_h58" USING btree ("iy_id") WHERE "sps_rc_ss_to_is_h58"."variant" NOT IN ('provider-assignment', 'provider-default', 'provider-owner');--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP COLUMN "owner_id";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" ADD CONSTRAINT "sps_rc_identity_connection_fields" CHECK ("sps_rc_ss_to_is_h58"."variant" <> 'provider-connection' OR
      ("sps_rc_ss_to_is_h58"."label" IS NOT NULL AND "sps_rc_ss_to_is_h58"."external_account" IS NOT NULL AND "sps_rc_ss_to_is_h58"."version" IS NOT NULL AND "sps_rc_ss_to_is_h58"."active" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" ADD CONSTRAINT "sps_rc_identity_assignment_fields" CHECK ("sps_rc_ss_to_is_h58"."variant" NOT IN ('provider-assignment','provider-default') OR
      ("sps_rc_ss_to_is_h58"."capability" IS NOT NULL AND "sps_rc_ss_to_is_h58"."model" IS NOT NULL AND "sps_rc_ss_to_is_h58"."terms" IS NOT NULL));
ALTER TABLE "sps_rc_ss_to_is_h58" DROP CONSTRAINT "sps_rc_identity_assignment_fields";--> statement-breakpoint
DROP INDEX "sps_rc_identity_principal";--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_subject_current_provider_connection" ON "sps_rc_ss_to_is_h58" USING btree ("st_id") WHERE "sps_rc_ss_to_is_h58"."variant" = 'provider-connection';--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_identity_principal" ON "sps_rc_ss_to_is_h58" USING btree ("iy_id");--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP COLUMN "capability";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" DROP COLUMN "model";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_is_h58" ADD CONSTRAINT "sps_rc_identity_supported_provider_variant" CHECK ("sps_rc_ss_to_is_h58"."variant" NOT LIKE 'provider-%' OR "sps_rc_ss_to_is_h58"."variant" IN ('provider-connection','provider-connection-history'));
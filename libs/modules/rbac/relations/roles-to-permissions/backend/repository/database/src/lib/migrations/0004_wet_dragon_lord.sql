DROP INDEX "sps_rc_role_permission_unique";--> statement-breakpoint
ALTER TABLE "sps_rc_rs_to_ps_mz2" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_role_permission_unique" ON "sps_rc_rs_to_ps_mz2" USING btree ("re_id","pn_id") WHERE "sps_rc_rs_to_ps_mz2"."deleted_at" is null;
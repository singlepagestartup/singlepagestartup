CREATE INDEX "sps_rc_permission_role_lookup" ON "sps_rc_rs_to_ps_mz2" USING btree ("pn_id","re_id");--> statement-breakpoint
ALTER TABLE "sps_rc_rs_to_ps_mz2" DROP COLUMN "condition";
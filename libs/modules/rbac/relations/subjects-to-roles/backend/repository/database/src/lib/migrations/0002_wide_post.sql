DROP INDEX "sps_rc_subject_role_unique";--> statement-breakpoint
ALTER TABLE "sps_rc_ss_to_rs_3nw" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_subject_role_unique" ON "sps_rc_ss_to_rs_3nw" USING btree ("st_id","re_id") WHERE "sps_rc_ss_to_rs_3nw"."deleted_at" is null;
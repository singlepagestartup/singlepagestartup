DROP INDEX "sps_rc_permission_type_method_path_unique";--> statement-breakpoint
ALTER TABLE "sps_rc_permission" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_rc_permission_type_method_path_unique" ON "sps_rc_permission" USING btree ("type","method","path") WHERE "sps_rc_permission"."deleted_at" is null;
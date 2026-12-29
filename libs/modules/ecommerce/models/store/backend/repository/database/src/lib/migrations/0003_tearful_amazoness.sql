DROP INDEX "ee_store_one_primary";--> statement-breakpoint
ALTER TABLE "sps_ee_store" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "ee_store_one_primary" ON "sps_ee_store" USING btree ("variant") WHERE "sps_ee_store"."variant" = 'primary' AND "sps_ee_store"."deleted_at" IS NULL;
DROP INDEX "sl_chat_cover_file";--> statement-breakpoint
ALTER TABLE "sl_cs_to_fe_se_me_fs_d7x" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sl_chat_cover_file" ON "sl_cs_to_fe_se_me_fs_d7x" USING btree ("ct_id") WHERE "sl_cs_to_fe_se_me_fs_d7x"."variant" = 'cover' AND "sl_cs_to_fe_se_me_fs_d7x"."deleted_at" IS NULL;
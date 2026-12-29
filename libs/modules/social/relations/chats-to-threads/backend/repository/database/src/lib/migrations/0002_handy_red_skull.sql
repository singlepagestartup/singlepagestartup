DROP INDEX "sl_chat_thread_unique";--> statement-breakpoint
DROP INDEX "sl_chat_default_thread_unique";--> statement-breakpoint
ALTER TABLE "sl_cs_to_ts_v33" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "sl_chat_thread_unique" ON "sl_cs_to_ts_v33" USING btree ("ct_id","td_id") WHERE "sl_cs_to_ts_v33"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sl_chat_default_thread_unique" ON "sl_cs_to_ts_v33" USING btree ("ct_id") WHERE "sl_cs_to_ts_v33"."variant" = 'default' AND "sl_cs_to_ts_v33"."deleted_at" IS NULL;
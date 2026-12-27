DROP INDEX "rc_store_owner_unique";--> statement-breakpoint
DROP INDEX "rc_store_assistant_subject";--> statement-breakpoint
ALTER TABLE "rc_ss_to_ee_me_ss_htr" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_store_owner_unique" ON "rc_ss_to_ee_me_ss_htr" USING btree ("ee_me_se_id") WHERE "rc_ss_to_ee_me_ss_htr"."variant" = 'owner' AND "rc_ss_to_ee_me_ss_htr"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_store_assistant_subject" ON "rc_ss_to_ee_me_ss_htr" USING btree ("st_id") WHERE "rc_ss_to_ee_me_ss_htr"."variant" = 'assistant' AND "rc_ss_to_ee_me_ss_htr"."deleted_at" IS NULL;
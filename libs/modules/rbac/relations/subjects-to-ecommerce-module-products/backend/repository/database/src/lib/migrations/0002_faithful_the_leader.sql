DROP INDEX "rc_product_owner_unique";--> statement-breakpoint
ALTER TABLE "rc_ss_to_ee_me_ps_whq" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_product_owner_unique" ON "rc_ss_to_ee_me_ps_whq" USING btree ("ee_me_pt_id") WHERE "rc_ss_to_ee_me_ps_whq"."variant" = 'owner' AND "rc_ss_to_ee_me_ps_whq"."deleted_at" IS NULL;
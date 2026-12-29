DROP INDEX "rc_product_owner_unique";--> statement-breakpoint
CREATE INDEX "rc_product_subjects" ON "rc_ss_to_ee_me_ps_whq" USING btree ("ee_me_pt_id","variant");
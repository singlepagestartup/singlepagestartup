DROP INDEX "rc_store_owner_unique";--> statement-breakpoint
DROP INDEX "rc_store_assistant_subject";--> statement-breakpoint
CREATE INDEX "rc_store_subjects" ON "rc_ss_to_ee_me_ss_htr" USING btree ("ee_me_se_id","variant");--> statement-breakpoint
CREATE INDEX "rc_subject_stores" ON "rc_ss_to_ee_me_ss_htr" USING btree ("st_id","variant");
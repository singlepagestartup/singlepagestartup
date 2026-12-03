ALTER TABLE "rc_subject_to_file_storage_file" DROP CONSTRAINT "rc_private_file_owner_variant";--> statement-breakpoint
DROP INDEX "rc_private_file_owner";--> statement-breakpoint
CREATE INDEX "rc_file_subjects" ON "rc_subject_to_file_storage_file" USING btree ("file_storage_file_id","variant");
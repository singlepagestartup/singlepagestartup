DROP INDEX "rc_social_chat_owner";--> statement-breakpoint
CREATE INDEX "rc_chat_subjects" ON "rc_subject_to_social_chat" USING btree ("social_chat_id","variant");
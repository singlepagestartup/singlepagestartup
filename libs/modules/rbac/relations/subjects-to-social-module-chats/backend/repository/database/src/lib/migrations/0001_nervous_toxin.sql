DROP INDEX "rc_social_chat_owner";--> statement-breakpoint
DROP INDEX "rc_subject_social_chat_role";--> statement-breakpoint
ALTER TABLE "rc_subject_to_social_chat" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_social_chat_owner" ON "rc_subject_to_social_chat" USING btree ("social_chat_id") WHERE "rc_subject_to_social_chat"."variant" = 'owner' AND "rc_subject_to_social_chat"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_subject_social_chat_role" ON "rc_subject_to_social_chat" USING btree ("subject_id","social_chat_id","variant") WHERE "rc_subject_to_social_chat"."deleted_at" IS NULL;
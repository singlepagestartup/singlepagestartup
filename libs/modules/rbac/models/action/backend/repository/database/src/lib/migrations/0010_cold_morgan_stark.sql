ALTER TABLE "rc_action" ALTER COLUMN "expires_at" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "rc_action_expires_at_idx" ON "rc_action" USING btree ("expires_at") WHERE "rc_action"."expires_at" is not null;--> statement-breakpoint
ALTER TABLE "rc_action" ADD CONSTRAINT "rc_action_expiry_required" CHECK ("rc_action"."expires_at" IS NOT NULL OR "rc_action"."variant" = 'operation');
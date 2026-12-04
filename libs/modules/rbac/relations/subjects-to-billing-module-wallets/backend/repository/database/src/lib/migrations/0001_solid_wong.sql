ALTER TABLE "sps_rc_subject_wallet" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_wallet" ADD COLUMN "delegate_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
CREATE INDEX "sps_rc_wallet_delegates" ON "sps_rc_subject_wallet" USING gin ("delegate_ids");
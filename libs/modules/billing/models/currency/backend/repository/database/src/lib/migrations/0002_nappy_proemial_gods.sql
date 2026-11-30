ALTER TABLE "sps_bg_currency" ADD COLUMN "rate_fetch_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD COLUMN "rate_fetch_interval_seconds" integer DEFAULT 86400 NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD COLUMN "rate_provider" text;--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD COLUMN "rate_quote_currency_id" uuid;--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD COLUMN "rate_fetch_checkpoint" jsonb;--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD CONSTRAINT "sps_bg_currency_rate_interval" CHECK ("sps_bg_currency"."rate_fetch_interval_seconds" >= 60);--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD CONSTRAINT "sps_bg_currency_rate_settings" CHECK (NOT "sps_bg_currency"."rate_fetch_enabled"
    OR ("sps_bg_currency"."rate_quote_currency_id" IS NOT NULL AND "sps_bg_currency"."rate_provider" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD CONSTRAINT "sps_bg_currency_rate_quote" CHECK ("sps_bg_currency"."rate_quote_currency_id" <> "sps_bg_currency"."id");--> statement-breakpoint
ALTER TABLE "sps_bg_currency" ADD CONSTRAINT "sps_bg_currency_rate_provider" CHECK (length(trim("sps_bg_currency"."rate_provider")) BETWEEN 1 AND 100);
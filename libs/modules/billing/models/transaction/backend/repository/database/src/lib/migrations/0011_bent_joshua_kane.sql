ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_posting_terms";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_transaction_amount_positive";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_transaction_valid_kind";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "work_amount" numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "provider_amount" numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "charge_label" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "provider_confirmation" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "wallet_posting";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "currency_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "funding_precision";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "settlement";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_wallet_posting_terms" CHECK ("sps_bg_transaction"."operation_type" IS NULL OR ("sps_bg_transaction"."operation_key" IS NOT NULL AND "sps_bg_transaction"."kind" = 'transfer'));--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_amount_positive" CHECK ("sps_bg_transaction"."amount" > 0 OR ("sps_bg_transaction"."kind" = 'charge' AND "sps_bg_transaction"."amount" = 0));--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_valid_kind" CHECK (("sps_bg_transaction"."kind" = 'reserve' AND "sps_bg_transaction"."state" IN ('held','released','settled')) OR ("sps_bg_transaction"."kind" IN ('transfer', 'allocation', 'movement', 'charge') AND "sps_bg_transaction"."state" = 'posted'));
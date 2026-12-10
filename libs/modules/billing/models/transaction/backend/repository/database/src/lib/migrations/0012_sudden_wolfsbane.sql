ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_transaction_amount_positive";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_transaction_valid_kind";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "provider_charge_id" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "provider_balance_transaction_id" text;--> statement-breakpoint
CREATE INDEX "sps_bg_payment_confirmation" ON "sps_bg_transaction" USING btree ("provider","provider_confirmation") WHERE "sps_bg_transaction"."kind" = 'payment';--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_amount_positive" CHECK ("sps_bg_transaction"."amount" > 0 OR ("sps_bg_transaction"."kind" IN ('charge','payment') AND "sps_bg_transaction"."amount" = 0));--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_valid_kind" CHECK (("sps_bg_transaction"."kind" = 'reserve' AND "sps_bg_transaction"."state" IN ('held','released','settled')) OR ("sps_bg_transaction"."kind" IN ('transfer', 'allocation', 'movement', 'charge', 'payment') AND "sps_bg_transaction"."state" = 'posted'));
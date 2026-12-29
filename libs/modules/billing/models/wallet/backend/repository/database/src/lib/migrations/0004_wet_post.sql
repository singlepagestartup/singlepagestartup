ALTER TABLE "sps_bg_wallet" DROP CONSTRAINT "sps_bg_wallet_currency_policy";--> statement-breakpoint
ALTER TABLE "sps_bg_wallet" DROP COLUMN "currency_mode";--> statement-breakpoint
ALTER TABLE "sps_bg_wallet" DROP COLUMN "allowed_currency_ids";
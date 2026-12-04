DROP INDEX "sps_bg_wallet_settlement";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "reservation_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "provider_wallet_id";
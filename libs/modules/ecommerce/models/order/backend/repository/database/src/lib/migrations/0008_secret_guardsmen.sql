DROP INDEX "sps_ee_order_wallet_receipt";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "checkout_order_id";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "wallet_receipt_id";
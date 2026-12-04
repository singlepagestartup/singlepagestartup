ALTER TABLE "sps_ee_order" ADD COLUMN "bank_quote" jsonb;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "wallet_checkout" jsonb;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "checkout_order_id" uuid;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "wallet_receipt_id" uuid;--> statement-breakpoint
CREATE INDEX "sps_ee_order_wallet_receipt" ON "sps_ee_order" USING btree ("wallet_receipt_id");
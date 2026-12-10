ALTER TABLE "sps_ee_order_transaction" DROP CONSTRAINT "sps_ee_receipt_allocation";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP CONSTRAINT "sps_ee_order_transaction_positive";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ALTER COLUMN "amount" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "sps_ee_order_transaction_receipt" ON "sps_ee_order_transaction" USING btree ("transaction_id");--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "purpose";
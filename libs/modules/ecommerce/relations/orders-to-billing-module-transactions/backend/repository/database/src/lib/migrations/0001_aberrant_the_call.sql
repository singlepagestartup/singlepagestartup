DROP INDEX "sps_ee_receipt_allocation_key";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD COLUMN "charge_id" uuid;--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "allocation_key";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "fee_index";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_receipt_allocation" UNIQUE NULLS NOT DISTINCT("transaction_id","order_id","order_line_id","purpose","charge_id");
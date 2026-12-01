ALTER TABLE "sps_ee_order_transaction" DROP CONSTRAINT "sps_ee_order_transaction_currency_id_sps_bg_currency_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "currency_id";
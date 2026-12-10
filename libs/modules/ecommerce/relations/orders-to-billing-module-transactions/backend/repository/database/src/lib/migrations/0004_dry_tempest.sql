ALTER TABLE "sps_ee_order_transaction" DROP CONSTRAINT "sps_ee_order_transaction_order_line_id_sps_ee_os_to_ps_d4c_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP CONSTRAINT "sps_ee_order_transaction_original_allocation_id_sps_ee_order_transaction_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "order_line_id";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "amount";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "charge_id";--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" DROP COLUMN "original_allocation_id";
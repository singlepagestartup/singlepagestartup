DROP INDEX "sps_ee_order_purchase_key_unique";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "purchase_key";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "purchase_attempt";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "payment_receipt_pending";--> statement-breakpoint
ALTER TABLE "sps_ee_order" DROP COLUMN "fulfillment_notification_status";
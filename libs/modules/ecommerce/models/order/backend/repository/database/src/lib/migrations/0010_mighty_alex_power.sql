ALTER TABLE "sps_ee_order" ADD COLUMN "purchase_key" text;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "purchase_attempt" jsonb;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "payment_receipt_pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_ee_order" ADD COLUMN "fulfillment_notification_status" text;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_ee_order_purchase_key_unique" ON "sps_ee_order" USING btree ("purchase_key") WHERE "sps_ee_order"."purchase_key" is not null;
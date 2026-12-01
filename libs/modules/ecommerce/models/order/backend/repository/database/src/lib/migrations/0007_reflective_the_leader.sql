CREATE TABLE "sps_ee_order_wallet_checkout" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"terms" jsonb NOT NULL,
	"receipt_id" uuid
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_wallet_checkout" ADD CONSTRAINT "sps_ee_order_wallet_checkout_order_id_sps_ee_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE cascade ON UPDATE no action;
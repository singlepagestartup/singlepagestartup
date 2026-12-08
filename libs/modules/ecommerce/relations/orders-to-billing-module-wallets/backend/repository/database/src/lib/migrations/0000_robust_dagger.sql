CREATE TABLE "sps_ee_order_wallet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"order_id" uuid NOT NULL,
	"billing_module_wallet_id" uuid NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_wallet" ADD CONSTRAINT "sps_ee_order_wallet_order_id_sps_ee_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_wallet" ADD CONSTRAINT "sps_ee_order_wallet_billing_module_wallet_id_sps_bg_wallet_id_fk" FOREIGN KEY ("billing_module_wallet_id") REFERENCES "public"."sps_bg_wallet"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ee_order_wallets" ON "sps_ee_order_wallet" USING btree ("order_id","variant");--> statement-breakpoint
CREATE INDEX "ee_wallet_orders" ON "sps_ee_order_wallet" USING btree ("billing_module_wallet_id","variant");
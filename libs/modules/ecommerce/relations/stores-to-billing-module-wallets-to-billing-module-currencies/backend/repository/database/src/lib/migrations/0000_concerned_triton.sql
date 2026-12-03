CREATE TABLE "sps_ee_store_wallet_currency" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"stores_to_billing_module_wallets_id" uuid NOT NULL,
	"billing_module_currency_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet_currency" ADD CONSTRAINT "sps_ee_store_wallet_currency_stores_to_billing_module_wallets_id_sps_ee_store_wallet_id_fk" FOREIGN KEY ("stores_to_billing_module_wallets_id") REFERENCES "public"."sps_ee_store_wallet"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet_currency" ADD CONSTRAINT "sps_ee_store_wallet_currency_billing_module_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("billing_module_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE restrict ON UPDATE no action;
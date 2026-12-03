CREATE TABLE "sps_ee_store_wallet_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'work-funding' NOT NULL,
	"stores_to_billing_module_wallets_id" uuid NOT NULL,
	"billing_module_transaction_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet_transaction" ADD CONSTRAINT "sps_ee_store_wallet_transaction_stores_to_billing_module_wallets_id_sps_ee_store_wallet_id_fk" FOREIGN KEY ("stores_to_billing_module_wallets_id") REFERENCES "public"."sps_ee_store_wallet"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet_transaction" ADD CONSTRAINT "sps_ee_store_wallet_transaction_billing_module_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("billing_module_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;
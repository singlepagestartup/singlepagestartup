CREATE TABLE "sps_ee_payment_wallet_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"variant" text DEFAULT 'revenue' NOT NULL,
	"order_payment_allocation_id" uuid NOT NULL,
	"stores_to_billing_module_wallets_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_payment_wallet_assignment" ADD CONSTRAINT "sps_ee_payment_wallet_assignment_order_payment_allocation_id_sps_ee_os_to_bg_me_pt_is_cvb_id_fk" FOREIGN KEY ("order_payment_allocation_id") REFERENCES "public"."sps_ee_os_to_bg_me_pt_is_cvb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_payment_wallet_assignment" ADD CONSTRAINT "sps_ee_payment_wallet_assignment_stores_to_billing_module_wallets_id_sps_ee_store_wallet_id_fk" FOREIGN KEY ("stores_to_billing_module_wallets_id") REFERENCES "public"."sps_ee_store_wallet"("id") ON DELETE restrict ON UPDATE no action;
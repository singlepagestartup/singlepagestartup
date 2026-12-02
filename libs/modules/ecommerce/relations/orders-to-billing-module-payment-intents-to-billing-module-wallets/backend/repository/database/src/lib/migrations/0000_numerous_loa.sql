CREATE TABLE "sps_ee_payment_deposit_wallet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"order_payment_allocation_id" uuid NOT NULL,
	"billing_module_wallet_id" uuid NOT NULL,
	CONSTRAINT "sps_ee_payment_deposit_wallet_order_payment_allocation_id_unique" UNIQUE("order_payment_allocation_id")
);
--> statement-breakpoint
ALTER TABLE "sps_ee_payment_deposit_wallet" ADD CONSTRAINT "sps_ee_payment_deposit_wallet_order_payment_allocation_id_sps_ee_os_to_bg_me_pt_is_cvb_id_fk" FOREIGN KEY ("order_payment_allocation_id") REFERENCES "public"."sps_ee_os_to_bg_me_pt_is_cvb"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_payment_deposit_wallet" ADD CONSTRAINT "sps_ee_payment_deposit_wallet_billing_module_wallet_id_sps_bg_wallet_id_fk" FOREIGN KEY ("billing_module_wallet_id") REFERENCES "public"."sps_bg_wallet"("id") ON DELETE restrict ON UPDATE no action;
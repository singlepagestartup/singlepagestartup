CREATE TABLE "sps_ee_order_line_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"orders_to_products_id" uuid NOT NULL,
	"billing_module_transaction_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_transaction" ADD CONSTRAINT "sps_ee_order_line_transaction_orders_to_products_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("orders_to_products_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_transaction" ADD CONSTRAINT "sps_ee_order_line_transaction_billing_module_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("billing_module_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;
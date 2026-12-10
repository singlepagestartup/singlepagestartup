CREATE TABLE "sps_ee_payment_offer_attribute" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'bank-tariff' NOT NULL,
	"order_payment_allocation_id" uuid NOT NULL,
	"stores_to_products_to_attributes_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_payment_offer_attribute" ADD CONSTRAINT "sps_ee_payment_offer_attribute_order_payment_allocation_id_sps_ee_os_to_bg_me_pt_is_cvb_id_fk" FOREIGN KEY ("order_payment_allocation_id") REFERENCES "public"."sps_ee_os_to_bg_me_pt_is_cvb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_payment_offer_attribute" ADD CONSTRAINT "sps_ee_payment_offer_attribute_stores_to_products_to_attributes_id_sps_ee_ss_to_ps_to_as_v04_id_fk" FOREIGN KEY ("stores_to_products_to_attributes_id") REFERENCES "public"."sps_ee_ss_to_ps_to_as_v04"("id") ON DELETE restrict ON UPDATE no action;
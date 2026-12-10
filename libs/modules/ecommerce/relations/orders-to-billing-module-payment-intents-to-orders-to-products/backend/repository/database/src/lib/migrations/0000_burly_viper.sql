CREATE TABLE "sps_ee_payment_order_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'accepted' NOT NULL,
	"order_payment_allocation_id" uuid NOT NULL,
	"order_line_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_payment_order_line" ADD CONSTRAINT "sps_ee_payment_order_line_order_payment_allocation_id_sps_ee_os_to_bg_me_pt_is_cvb_id_fk" FOREIGN KEY ("order_payment_allocation_id") REFERENCES "public"."sps_ee_os_to_bg_me_pt_is_cvb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_payment_order_line" ADD CONSTRAINT "sps_ee_payment_order_line_order_line_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE restrict ON UPDATE no action;
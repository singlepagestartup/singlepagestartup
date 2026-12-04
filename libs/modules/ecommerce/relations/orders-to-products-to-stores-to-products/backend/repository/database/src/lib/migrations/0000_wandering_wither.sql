CREATE TABLE "sps_ee_order_line_offer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'selected' NOT NULL,
	"order_line_id" uuid NOT NULL,
	"offer_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_offer" ADD CONSTRAINT "sps_ee_order_line_offer_order_line_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_offer" ADD CONSTRAINT "sps_ee_order_line_offer_offer_id_sps_ee_ss_to_ps_vn7_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE restrict ON UPDATE no action;
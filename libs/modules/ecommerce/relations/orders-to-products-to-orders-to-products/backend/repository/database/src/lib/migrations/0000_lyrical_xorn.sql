CREATE TABLE "sps_ee_order_line_child" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'child' NOT NULL,
	"parent_line_id" uuid NOT NULL,
	"child_line_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_child" ADD CONSTRAINT "sps_ee_order_line_child_parent_line_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("parent_line_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_line_child" ADD CONSTRAINT "sps_ee_order_line_child_child_line_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("child_line_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "sps_rc_store_assistant_customer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'customer' NOT NULL,
	"subjects_to_ecommerce_module_stores_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_store_assistant_customer" ADD CONSTRAINT "sps_rc_store_assistant_customer_subjects_to_ecommerce_module_stores_id_rc_ss_to_ee_me_ss_htr_id_fk" FOREIGN KEY ("subjects_to_ecommerce_module_stores_id") REFERENCES "public"."rc_ss_to_ee_me_ss_htr"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_store_assistant_customer" ADD CONSTRAINT "sps_rc_store_assistant_customer_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE cascade ON UPDATE no action;
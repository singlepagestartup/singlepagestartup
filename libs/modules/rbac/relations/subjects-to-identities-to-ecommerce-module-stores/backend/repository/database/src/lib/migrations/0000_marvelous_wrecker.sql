CREATE TABLE "sps_rc_identity_assignment_store" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'scope' NOT NULL,
	"subjects_to_identities_id" uuid NOT NULL,
	"ecommerce_module_store_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_identity_assignment_store" ADD CONSTRAINT "sps_rc_identity_assignment_store_subjects_to_identities_id_sps_rc_ss_to_is_h58_id_fk" FOREIGN KEY ("subjects_to_identities_id") REFERENCES "public"."sps_rc_ss_to_is_h58"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_identity_assignment_store" ADD CONSTRAINT "sps_rc_identity_assignment_store_ecommerce_module_store_id_sps_ee_store_id_fk" FOREIGN KEY ("ecommerce_module_store_id") REFERENCES "public"."sps_ee_store"("id") ON DELETE cascade ON UPDATE no action;
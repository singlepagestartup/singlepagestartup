CREATE TABLE "sps_rc_identity_connection_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'provider-connection' NOT NULL,
	"subjects_to_identities_id" uuid NOT NULL,
	"billing_module_transaction_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_identity_connection_transaction" ADD CONSTRAINT "sps_rc_identity_connection_transaction_subjects_to_identities_id_sps_rc_ss_to_is_h58_id_fk" FOREIGN KEY ("subjects_to_identities_id") REFERENCES "public"."sps_rc_ss_to_is_h58"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_identity_connection_transaction" ADD CONSTRAINT "sps_rc_identity_connection_transaction_billing_module_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("billing_module_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;
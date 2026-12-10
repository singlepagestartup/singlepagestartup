CREATE TABLE "sps_sl_source_scope_offer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'scope' NOT NULL,
	"profiles_to_knowledge_module_sources_id" uuid NOT NULL,
	"stores_to_products_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_sl_source_scope_offer" ADD CONSTRAINT "sps_sl_source_scope_offer_profiles_to_knowledge_module_sources_id_sl_ps_to_ke_me_ss_gch_id_fk" FOREIGN KEY ("profiles_to_knowledge_module_sources_id") REFERENCES "public"."sl_ps_to_ke_me_ss_gch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_sl_source_scope_offer" ADD CONSTRAINT "sps_sl_source_scope_offer_stores_to_products_id_sps_ee_ss_to_ps_vn7_id_fk" FOREIGN KEY ("stores_to_products_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE restrict ON UPDATE no action;
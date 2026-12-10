CREATE TABLE "sps_sl_source_scope_thread" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'scope' NOT NULL,
	"profiles_to_knowledge_module_sources_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_sl_source_scope_thread" ADD CONSTRAINT "sps_sl_source_scope_thread_profiles_to_knowledge_module_sources_id_sl_ps_to_ke_me_ss_gch_id_fk" FOREIGN KEY ("profiles_to_knowledge_module_sources_id") REFERENCES "public"."sl_ps_to_ke_me_ss_gch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_sl_source_scope_thread" ADD CONSTRAINT "sps_sl_source_scope_thread_thread_id_sl_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."sl_thread"("id") ON DELETE restrict ON UPDATE no action;
CREATE TABLE "sps_ee_stores_to_crm_funnels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"slug" text NOT NULL,
	"funnel_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	CONSTRAINT "ee_store_funnel_slug_format" CHECK (length("sps_ee_stores_to_crm_funnels"."slug") <= 200 AND "sps_ee_stores_to_crm_funnels"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND "sps_ee_stores_to_crm_funnels"."slug" <> 'new')
);
--> statement-breakpoint
ALTER TABLE "sps_ee_stores_to_crm_funnels" ADD CONSTRAINT "sps_ee_stores_to_crm_funnels_funnel_id_sps_cm_funnel_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "public"."sps_cm_funnel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_stores_to_crm_funnels" ADD CONSTRAINT "sps_ee_stores_to_crm_funnels_store_id_sps_ee_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."sps_ee_store"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ee_store_funnel_owner" ON "sps_ee_stores_to_crm_funnels" USING btree ("funnel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ee_store_funnel_slug" ON "sps_ee_stores_to_crm_funnels" USING btree ("store_id","slug");
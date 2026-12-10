CREATE TABLE "sps_cm_task_event_offer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'offer' NOT NULL,
	"task_to_stage_id" uuid NOT NULL,
	"ecommerce_module_stores_to_products_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_offer" ADD CONSTRAINT "sps_cm_task_event_offer_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_offer" ADD CONSTRAINT "sps_cm_task_event_offer_ecommerce_module_stores_to_products_id_sps_ee_ss_to_ps_vn7_id_fk" FOREIGN KEY ("ecommerce_module_stores_to_products_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE cascade ON UPDATE no action;
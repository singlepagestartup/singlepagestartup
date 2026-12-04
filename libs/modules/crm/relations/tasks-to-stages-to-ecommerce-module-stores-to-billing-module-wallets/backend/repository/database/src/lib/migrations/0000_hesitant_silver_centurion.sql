CREATE TABLE "sps_cm_task_event_store_wallet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'budget-revenue' NOT NULL,
	"task_to_stage_id" uuid NOT NULL,
	"stores_to_billing_module_wallets_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_store_wallet" ADD CONSTRAINT "sps_cm_task_event_store_wallet_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_store_wallet" ADD CONSTRAINT "sps_cm_task_event_store_wallet_stores_to_billing_module_wallets_id_sps_ee_store_wallet_id_fk" FOREIGN KEY ("stores_to_billing_module_wallets_id") REFERENCES "public"."sps_ee_store_wallet"("id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "sps_cm_task_event_currency" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'cart' NOT NULL,
	"task_to_stage_id" uuid NOT NULL,
	"billing_module_currency_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_currency" ADD CONSTRAINT "sps_cm_task_event_currency_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_event_currency" ADD CONSTRAINT "sps_cm_task_event_currency_billing_module_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("billing_module_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE cascade ON UPDATE no action;
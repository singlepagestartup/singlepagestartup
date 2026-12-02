CREATE TABLE "sps_cm_task_stage_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"task_to_stage_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	CONSTRAINT "sps_cm_task_stage_transaction_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_stage_transaction" ADD CONSTRAINT "sps_cm_task_stage_transaction_task_to_stage_id_sps_cm_tasks_to_stages_id_fk" FOREIGN KEY ("task_to_stage_id") REFERENCES "public"."sps_cm_tasks_to_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_stage_transaction" ADD CONSTRAINT "sps_cm_task_stage_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cm_transaction_for_task_event" ON "sps_cm_task_stage_transaction" USING btree ("task_to_stage_id");
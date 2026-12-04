CREATE TABLE "sps_cm_task_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"task_id" uuid NOT NULL,
	"stage_id" text,
	"event_id" uuid,
	"budget" numeric(44, 18),
	"run_budget" numeric(44, 18),
	CONSTRAINT "sps_cm_task_transaction_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_transaction" ADD CONSTRAINT "sps_cm_task_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cm_transaction_task_budget" ON "sps_cm_task_transaction" USING btree ("task_id","stage_id","event_id");
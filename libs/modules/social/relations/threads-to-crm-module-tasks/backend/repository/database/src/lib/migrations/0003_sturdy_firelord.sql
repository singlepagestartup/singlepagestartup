CREATE TABLE "sl_thread_to_crm_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"class_name" text,
	"thread_id" uuid NOT NULL,
	"crm_task_id" uuid NOT NULL,
	"deleted_at" timestamp (3) with time zone
);
--> statement-breakpoint
ALTER TABLE "sl_thread_to_crm_task" ADD CONSTRAINT "sl_thread_to_crm_task_thread_id_sl_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."sl_thread"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sl_thread_to_crm_task" ADD CONSTRAINT "sl_thread_to_crm_task_crm_task_id_sps_cm_task_id_fk" FOREIGN KEY ("crm_task_id") REFERENCES "public"."sps_cm_task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sl_thread_task_owner" ON "sl_thread_to_crm_task" USING btree ("thread_id") WHERE "sl_thread_to_crm_task"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "sl_task_thread_lookup" ON "sl_thread_to_crm_task" USING btree ("crm_task_id");
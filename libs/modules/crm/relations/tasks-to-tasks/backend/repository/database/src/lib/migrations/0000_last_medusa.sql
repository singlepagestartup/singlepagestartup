CREATE TABLE "sps_cm_task_to_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'consultation' NOT NULL,
	"task_id" uuid NOT NULL,
	"related_task_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_cm_task_to_task" ADD CONSTRAINT "sps_cm_task_to_task_task_id_sps_cm_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."sps_cm_task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_cm_task_to_task" ADD CONSTRAINT "sps_cm_task_to_task_related_task_id_sps_cm_task_id_fk" FOREIGN KEY ("related_task_id") REFERENCES "public"."sps_cm_task"("id") ON DELETE cascade ON UPDATE no action;
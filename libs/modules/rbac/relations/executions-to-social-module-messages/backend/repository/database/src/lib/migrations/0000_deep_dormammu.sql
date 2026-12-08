CREATE TABLE "sps_rc_execution_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"execution_id" uuid NOT NULL,
	"social_module_message_id" uuid NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_rc_execution_message" ADD CONSTRAINT "rc_execution_message_execution_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."sps_rc_execution"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_execution_message" ADD CONSTRAINT "rc_execution_message_social_fk" FOREIGN KEY ("social_module_message_id") REFERENCES "public"."sl_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rc_execution_messages" ON "sps_rc_execution_message" USING btree ("execution_id","variant","social_module_message_id");--> statement-breakpoint
CREATE INDEX "rc_message_executions" ON "sps_rc_execution_message" USING btree ("social_module_message_id","variant");
CREATE TABLE "sps_agent_work_attempt_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"work_attempt_id" uuid NOT NULL,
	"billing_module_transaction_id" uuid NOT NULL,
	"variant" text NOT NULL,
	CONSTRAINT "sps_agent_work_transaction_role_check" CHECK ("sps_agent_work_attempt_transaction"."variant" in ('reservation','work','expense'))
);
--> statement-breakpoint
ALTER TABLE "sps_agent_work_attempt_transaction" ADD CONSTRAINT "sps_agent_work_attempt_transaction_work_attempt_id_sps_agent_work_attempt_id_fk" FOREIGN KEY ("work_attempt_id") REFERENCES "public"."sps_agent_work_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_agent_work_attempt_transaction" ADD CONSTRAINT "sps_agent_work_attempt_transaction_billing_module_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("billing_module_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_agent_work_transaction_role" ON "sps_agent_work_attempt_transaction" USING btree ("work_attempt_id","variant");--> statement-breakpoint
CREATE UNIQUE INDEX "sps_agent_transaction_attempt_role" ON "sps_agent_work_attempt_transaction" USING btree ("billing_module_transaction_id","variant");
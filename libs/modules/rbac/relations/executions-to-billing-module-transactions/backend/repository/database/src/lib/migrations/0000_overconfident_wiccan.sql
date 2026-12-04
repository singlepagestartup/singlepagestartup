CREATE TABLE "sps_rc_execution_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"execution_id" uuid NOT NULL,
	"billing_module_transaction_id" uuid NOT NULL,
	"variant" text NOT NULL,
	CONSTRAINT "rc_execution_transaction_role_check" CHECK ("sps_rc_execution_transaction"."variant" in ('reservation','payout'))
);
--> statement-breakpoint
ALTER TABLE "sps_rc_execution_transaction" ADD CONSTRAINT "rc_execution_transaction_execution_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."sps_rc_execution"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_execution_transaction" ADD CONSTRAINT "rc_execution_transaction_billing_fk" FOREIGN KEY ("billing_module_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_execution_transaction_role" ON "sps_rc_execution_transaction" USING btree ("execution_id","variant");--> statement-breakpoint
CREATE UNIQUE INDEX "rc_transaction_execution_role" ON "sps_rc_execution_transaction" USING btree ("billing_module_transaction_id","variant");
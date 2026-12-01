CREATE TABLE "sps_rc_subject_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"store_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"advance_recipient_id" uuid,
	"settlement_provider_subject_id" uuid,
	"operation_key" text NOT NULL,
	"provider_work" jsonb,
	"work_funding" jsonb,
	CONSTRAINT "sps_rc_subject_transaction_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
ALTER TABLE "sps_rc_subject_transaction" ADD CONSTRAINT "sps_rc_subject_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_work_transaction_key" ON "sps_rc_subject_transaction" USING btree ("store_id","operation_key");
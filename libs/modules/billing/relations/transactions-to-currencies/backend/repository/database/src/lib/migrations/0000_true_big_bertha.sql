CREATE TABLE "sps_bg_transaction_currency" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variant" text DEFAULT 'denomination' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"currency_id" uuid NOT NULL,
	"precision" integer,
	CONSTRAINT "sps_bg_transaction_currency_precision" CHECK ("sps_bg_transaction_currency"."precision" BETWEEN 0 AND 18)
);
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_currency" ADD CONSTRAINT "sps_bg_transaction_currency_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_currency" ADD CONSTRAINT "sps_bg_transaction_currency_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_currency_transaction" ON "sps_bg_transaction_currency" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_currency_currency" ON "sps_bg_transaction_currency" USING btree ("currency_id");
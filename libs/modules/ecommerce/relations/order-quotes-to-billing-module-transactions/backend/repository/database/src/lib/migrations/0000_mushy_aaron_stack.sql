CREATE TABLE "sps_ee_order_quote_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quote_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	CONSTRAINT "sps_ee_order_quote_transaction_quote_id_unique" UNIQUE("quote_id")
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_quote_transaction" ADD CONSTRAINT "sps_ee_order_quote_transaction_quote_id_sps_ee_order_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_quote_transaction" ADD CONSTRAINT "sps_ee_order_quote_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_ee_order_quote_transaction_source" ON "sps_ee_order_quote_transaction" USING btree ("transaction_id");
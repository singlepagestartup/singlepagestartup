CREATE TABLE "sps_bg_invoice_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variant" text DEFAULT 'payment' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sps_bg_invoice_transaction" ADD CONSTRAINT "sps_bg_invoice_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_invoice_transaction" ADD CONSTRAINT "sps_bg_invoice_transaction_invoice_id_sps_bg_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."sps_bg_invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_invoice_transaction_transaction" ON "sps_bg_invoice_transaction" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "sps_bg_invoice_transaction_invoice" ON "sps_bg_invoice_transaction" USING btree ("invoice_id");
CREATE TABLE "sps_ee_order_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"class_name" text,
	"order_id" uuid NOT NULL,
	"order_line_id" uuid,
	"transaction_id" uuid NOT NULL,
	"currency_id" uuid NOT NULL,
	"amount" numeric(44, 18) NOT NULL,
	"purpose" text NOT NULL,
	"allocation_key" text NOT NULL,
	"original_allocation_id" uuid,
	"charge_id" text,
	CONSTRAINT "sps_ee_order_transaction_positive" CHECK ("sps_ee_order_transaction"."amount">0)
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_order_transaction_order_id_sps_ee_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_order_transaction_order_line_id_sps_ee_os_to_ps_d4c_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "public"."sps_ee_os_to_ps_d4c"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_order_transaction_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_order_transaction_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_transaction" ADD CONSTRAINT "sps_ee_order_transaction_original_allocation_id_sps_ee_order_transaction_id_fk" FOREIGN KEY ("original_allocation_id") REFERENCES "public"."sps_ee_order_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_ee_receipt_allocation_key" ON "sps_ee_order_transaction" USING btree ("transaction_id","allocation_key");--> statement-breakpoint
CREATE INDEX "sps_ee_order_transaction_order" ON "sps_ee_order_transaction" USING btree ("order_id");
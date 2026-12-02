CREATE TABLE "sps_ee_order_checkout" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quote_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	CONSTRAINT "sps_ee_order_checkout_quote_id_unique" UNIQUE("quote_id"),
	CONSTRAINT "sps_ee_checkout_distinct_orders" CHECK ("sps_ee_order_checkout"."quote_id"<>"sps_ee_order_checkout"."order_id")
);
--> statement-breakpoint
ALTER TABLE "sps_ee_order_checkout" ADD CONSTRAINT "sps_ee_order_checkout_quote_id_sps_ee_order_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_order_checkout" ADD CONSTRAINT "sps_ee_order_checkout_order_id_sps_ee_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_ee_order_checkout_source" ON "sps_ee_order_checkout" USING btree ("order_id");
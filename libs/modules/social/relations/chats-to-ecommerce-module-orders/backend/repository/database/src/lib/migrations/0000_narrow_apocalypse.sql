CREATE TABLE "sl_chat_to_ecommerce_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"class_name" text,
	"chat_id" uuid NOT NULL,
	"ecommerce_order_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sl_chat_to_ecommerce_order" ADD CONSTRAINT "sl_chat_to_ecommerce_order_chat_id_sl_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."sl_chat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sl_chat_to_ecommerce_order" ADD CONSTRAINT "sl_chat_to_ecommerce_order_ecommerce_order_id_sps_ee_order_id_fk" FOREIGN KEY ("ecommerce_order_id") REFERENCES "public"."sps_ee_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sl_chat_order_lookup" ON "sl_chat_to_ecommerce_order" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "sl_order_chat_lookup" ON "sl_chat_to_ecommerce_order" USING btree ("ecommerce_order_id");
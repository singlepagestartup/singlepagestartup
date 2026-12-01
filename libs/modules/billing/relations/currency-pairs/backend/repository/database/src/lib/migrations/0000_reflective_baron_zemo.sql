CREATE TABLE "sps_bg_currency_pair" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"base_currency_id" uuid NOT NULL,
	"quote_currency_id" uuid NOT NULL,
	CONSTRAINT "sps_bg_currency_pair_distinct" CHECK ("sps_bg_currency_pair"."base_currency_id" <> "sps_bg_currency_pair"."quote_currency_id")
);
--> statement-breakpoint
ALTER TABLE "sps_bg_currency_pair" ADD CONSTRAINT "sps_bg_currency_pair_base_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("base_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_pair" ADD CONSTRAINT "sps_bg_currency_pair_quote_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("quote_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_currency_pair_unordered" ON "sps_bg_currency_pair" USING btree (least("base_currency_id","quote_currency_id"),greatest("base_currency_id","quote_currency_id"));
CREATE TABLE "sps_bg_currency_rate_source" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"base_currency_id" uuid NOT NULL,
	"quote_currency_id" uuid NOT NULL,
	"pair_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"interval_seconds" integer DEFAULT 86400 NOT NULL,
	"through" timestamp (3) with time zone,
	"pending_through" timestamp (3) with time zone,
	CONSTRAINT "sps_bg_rate_source_interval" CHECK ("sps_bg_currency_rate_source"."interval_seconds" >= 60),
	CONSTRAINT "sps_bg_rate_source_direction" CHECK ("sps_bg_currency_rate_source"."base_currency_id" <> "sps_bg_currency_rate_source"."quote_currency_id")
);
--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate_source" ADD CONSTRAINT "sps_bg_currency_rate_source_base_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("base_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate_source" ADD CONSTRAINT "sps_bg_currency_rate_source_quote_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("quote_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate_source" ADD CONSTRAINT "sps_bg_currency_rate_source_pair_id_sps_bg_currency_pair_id_fk" FOREIGN KEY ("pair_id") REFERENCES "public"."sps_bg_currency_pair"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_rate_source_key" ON "sps_bg_currency_rate_source" USING btree ("base_currency_id","quote_currency_id","provider");--> statement-breakpoint
CREATE INDEX "sps_bg_rate_source_pair" ON "sps_bg_currency_rate_source" USING btree ("pair_id");--> statement-breakpoint
CREATE INDEX "sps_bg_rate_source_schedule" ON "sps_bg_currency_rate_source" USING btree ("through") WHERE "sps_bg_currency_rate_source"."enabled";
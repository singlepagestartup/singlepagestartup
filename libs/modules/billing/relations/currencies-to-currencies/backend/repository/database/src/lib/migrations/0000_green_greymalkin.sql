CREATE TABLE "sps_bg_currency_rate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"base_currency_id" uuid NOT NULL,
	"quote_currency_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"observed_at" timestamp (3) with time zone NOT NULL,
	"rate" numeric NOT NULL,
	CONSTRAINT "sps_bg_currency_rate_pair" CHECK ("sps_bg_currency_rate"."base_currency_id" <> "sps_bg_currency_rate"."quote_currency_id"),
	CONSTRAINT "sps_bg_currency_rate_positive" CHECK ("sps_bg_currency_rate"."rate" > 0 AND "sps_bg_currency_rate"."rate" < 'Infinity'::numeric)
);
--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate" ADD CONSTRAINT "sps_bg_currency_rate_base_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("base_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate" ADD CONSTRAINT "sps_bg_currency_rate_quote_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("quote_currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_currency_rate_observation" ON "sps_bg_currency_rate" USING btree ("base_currency_id","quote_currency_id","provider","observed_at");
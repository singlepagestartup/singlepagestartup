DROP INDEX "sps_bg_currency_rate_observation";--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate" ADD COLUMN "pair_id" uuid;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate" ADD COLUMN "price_kind" text DEFAULT 'reference' NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_currency_rate" ADD CONSTRAINT "sps_bg_currency_rate_pair_id_sps_bg_currency_pair_id_fk" FOREIGN KEY ("pair_id") REFERENCES "public"."sps_bg_currency_pair"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_pair_rate_history" ON "sps_bg_currency_rate" USING btree ("pair_id","base_currency_id","provider","price_kind","observed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_currency_rate_observation" ON "sps_bg_currency_rate" USING btree ("base_currency_id","quote_currency_id","provider","price_kind","observed_at");
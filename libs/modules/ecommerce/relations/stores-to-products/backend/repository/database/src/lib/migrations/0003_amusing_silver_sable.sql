CREATE TABLE "sps_ee_bank_quote" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"terms" jsonb NOT NULL,
	"receipt_id" uuid,
	"order_id" uuid,
	"operation_key" text
);
--> statement-breakpoint
CREATE TABLE "sps_ee_bank_offer_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"offer_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"pair_id" uuid,
	"base_currency_id" uuid NOT NULL,
	"quote_currency_id" uuid NOT NULL,
	"bid" numeric,
	"ask" numeric,
	"fees" jsonb NOT NULL,
	"quote_seconds" integer NOT NULL,
	"actor_id" uuid NOT NULL,
	"source_observation_id" uuid,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "sps_ee_bank_quote" ADD CONSTRAINT "sps_ee_bank_quote_version_id_sps_ee_bank_offer_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."sps_ee_bank_offer_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_bank_offer_version" ADD CONSTRAINT "sps_ee_bank_offer_version_store_id_sps_ee_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."sps_ee_store"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_bank_offer_version" ADD CONSTRAINT "sps_ee_bank_offer_version_offer_id_sps_ee_ss_to_ps_vn7_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_ee_bank_offer_active" ON "sps_ee_bank_offer_version" USING btree ("offer_id") WHERE "sps_ee_bank_offer_version"."ends_at" is null;--> statement-breakpoint
CREATE INDEX "sps_ee_bank_offer_history" ON "sps_ee_bank_offer_version" USING btree ("store_id","offer_id","starts_at");
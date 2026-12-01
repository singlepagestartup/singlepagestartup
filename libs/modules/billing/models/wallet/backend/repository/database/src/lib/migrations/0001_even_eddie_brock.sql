ALTER TABLE "sps_bg_wallet" ADD COLUMN "currency_mode" text;--> statement-breakpoint
ALTER TABLE "sps_bg_wallet" ADD COLUMN "allowed_currency_ids" uuid[];--> statement-breakpoint
ALTER TABLE "sps_bg_wallet" ADD CONSTRAINT "sps_bg_wallet_currency_policy" CHECK (
    ("sps_bg_wallet"."currency_mode" IS NULL AND "sps_bg_wallet"."allowed_currency_ids" IS NULL) OR
    ("sps_bg_wallet"."allowed_currency_ids" IS NOT NULL AND
      (("sps_bg_wallet"."currency_mode" = 'single' AND cardinality("sps_bg_wallet"."allowed_currency_ids") = 1) OR
       ("sps_bg_wallet"."currency_mode" = 'multi' AND cardinality("sps_bg_wallet"."allowed_currency_ids") >= 1)))
  );
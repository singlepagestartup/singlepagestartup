ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_transaction_valid_kind";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "event_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "event_date" date;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "direction" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_kind_state" CHECK (("sps_bg_transaction"."kind" = 'entry'
        AND "sps_bg_transaction"."state" IN ('planned','done','cancelled','recorded')
        AND "sps_bg_transaction"."event_at" IS NOT NULL AND isfinite("sps_bg_transaction"."event_at")
        AND "sps_bg_transaction"."event_date" IS NOT NULL AND isfinite("sps_bg_transaction"."event_date")
        AND "sps_bg_transaction"."direction" IS NOT NULL AND "sps_bg_transaction"."direction" IN ('income','expense')
        AND "sps_bg_transaction"."purpose" ~ '[^[:space:]]'
        AND "sps_bg_transaction"."amount" <> 'NaN'::numeric AND "sps_bg_transaction"."advance_amount" = 0
        AND "sps_bg_transaction"."operation_key" IS NULL AND "sps_bg_transaction"."operation_type" IS NULL
        AND "sps_bg_transaction"."work_amount" IS NULL AND "sps_bg_transaction"."provider_amount" IS NULL
        AND "sps_bg_transaction"."charge_label" IS NULL AND "sps_bg_transaction"."provider" IS NULL
        AND "sps_bg_transaction"."provider_invoice_payment_id" IS NULL AND "sps_bg_transaction"."provider_charge_id" IS NULL
        AND "sps_bg_transaction"."provider_balance_transaction_id" IS NULL AND "sps_bg_transaction"."provider_confirmation" IS NULL)
        OR ("sps_bg_transaction"."event_at" IS NULL AND "sps_bg_transaction"."event_date" IS NULL AND "sps_bg_transaction"."direction" IS NULL AND (("sps_bg_transaction"."kind" = 'reserve' AND "sps_bg_transaction"."state" IN ('held','released','settled')) OR ("sps_bg_transaction"."kind" IN ('transfer', 'allocation', 'movement', 'charge', 'payment', 'payment-application') AND "sps_bg_transaction"."state" = 'posted'))));
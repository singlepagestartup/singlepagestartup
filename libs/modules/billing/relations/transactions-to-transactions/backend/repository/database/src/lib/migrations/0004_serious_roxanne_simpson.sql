ALTER TABLE "sps_bg_transaction_settlement" ADD COLUMN "allocated_amount" numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD CONSTRAINT "sps_bg_fulfilment_amount" CHECK (
     ("sps_bg_transaction_settlement"."variant" <> 'fulfilment' AND "sps_bg_transaction_settlement"."allocated_amount" IS NULL OR
      "sps_bg_transaction_settlement"."variant" = 'fulfilment' AND "sps_bg_transaction_settlement"."allocated_amount" IS NOT NULL
       AND "sps_bg_transaction_settlement"."allocated_amount" > 0 AND "sps_bg_transaction_settlement"."allocated_amount" <> 'NaN'::numeric)
      AND ("sps_bg_transaction_settlement"."variant" NOT IN ('fulfilment','origin') OR "sps_bg_transaction_settlement"."source_transaction_id" <> "sps_bg_transaction_settlement"."target_transaction_id"));
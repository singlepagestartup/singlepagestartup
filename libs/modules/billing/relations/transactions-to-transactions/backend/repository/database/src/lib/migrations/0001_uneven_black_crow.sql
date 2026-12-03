ALTER TABLE "sps_bg_transaction_settlement" DROP CONSTRAINT "sps_bg_transaction_settlement_settlement_transaction_id_unique";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" DROP CONSTRAINT "sps_bg_distinct_settlement";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD COLUMN "variant" text DEFAULT 'settlement' NOT NULL;--> statement-breakpoint
CREATE INDEX "sps_bg_settlement_transaction" ON "sps_bg_transaction_settlement" USING btree ("settlement_transaction_id");
DROP INDEX "sps_bg_external_credit_key";--> statement-breakpoint
DROP INDEX "sps_bg_wallet_posting_key";--> statement-breakpoint
CREATE INDEX "sps_bg_external_credit_key" ON "sps_bg_transaction" USING btree ("operation_key") WHERE "sps_bg_transaction"."operation_type" = 'deposit';--> statement-breakpoint
CREATE INDEX "sps_bg_wallet_posting_key" ON "sps_bg_transaction" USING btree (("wallet_posting"->>'senderWalletId'),"operation_type","operation_key") WHERE "sps_bg_transaction"."operation_type" IS NOT NULL;
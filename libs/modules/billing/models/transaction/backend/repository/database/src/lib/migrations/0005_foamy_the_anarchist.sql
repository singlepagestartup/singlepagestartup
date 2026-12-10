ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_operation_terms";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_amount_positive";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_distinct_parties";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_valid_kind";--> statement-breakpoint
DROP INDEX "sps_bg_transaction_key";--> statement-breakpoint
DROP INDEX "sps_bg_wallet_operation_key";--> statement-breakpoint
DROP INDEX "sps_bg_wallet_active_reserves";--> statement-breakpoint
DROP INDEX "sps_bg_wallet_task";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "operation_key" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_wallet_posting_key" ON "sps_bg_transaction" USING btree (("wallet_posting"->>'senderWalletId'),"operation_type","operation_key") WHERE "sps_bg_transaction"."operation_type" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "task_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "actor_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "sender_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "recipient_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "advance_recipient_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "work_funding";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "provider_work";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "event_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "stage_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "run_budget";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" DROP COLUMN "budget";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_wallet_posting_terms" CHECK (
      ("sps_bg_transaction"."operation_type" IS NULL AND "sps_bg_transaction"."wallet_posting" IS NULL)
      OR ("sps_bg_transaction"."operation_type" IS NOT NULL AND "sps_bg_transaction"."operation_key" IS NOT NULL AND "sps_bg_transaction"."kind"='transfer' AND "sps_bg_transaction"."wallet_posting" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_amount_positive" CHECK ("sps_bg_transaction"."amount" > 0);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_transaction_valid_kind" CHECK (("sps_bg_transaction"."kind" = 'reserve' AND "sps_bg_transaction"."state" IN ('held','released','settled')) OR ("sps_bg_transaction"."kind" = 'transfer' AND "sps_bg_transaction"."state" = 'posted'));
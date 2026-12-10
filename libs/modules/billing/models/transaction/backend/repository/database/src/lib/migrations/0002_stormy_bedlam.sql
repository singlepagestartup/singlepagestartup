ALTER TABLE "sps_bg_transaction" DROP CONSTRAINT "sps_bg_wallet_distinct_parties";--> statement-breakpoint
DROP INDEX "sps_bg_transaction_key";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "task_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "amount" SET DATA TYPE numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "advance_amount" SET DATA TYPE numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "advance_amount" SET DEFAULT '0';--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "run_budget" SET DATA TYPE numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ALTER COLUMN "budget" SET DATA TYPE numeric(44, 18);--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "operation_type" text;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD COLUMN "wallet_posting" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_wallet_operation_key" ON "sps_bg_transaction" USING btree ("actor_id","operation_type","operation_key") WHERE "sps_bg_transaction"."operation_type" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_bg_transaction_key" ON "sps_bg_transaction" USING btree ("store_id","operation_key") WHERE "sps_bg_transaction"."operation_type" IS NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_wallet_operation_terms" CHECK (
       ("sps_bg_transaction"."operation_type" IS NULL AND "sps_bg_transaction"."task_id" IS NOT NULL AND "sps_bg_transaction"."wallet_posting" IS NULL)
       OR ("sps_bg_transaction"."operation_type" IS NOT NULL AND "sps_bg_transaction"."task_id" IS NULL AND "sps_bg_transaction"."kind"='transfer' AND "sps_bg_transaction"."wallet_posting" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "sps_bg_transaction" ADD CONSTRAINT "sps_bg_wallet_distinct_parties" CHECK ("sps_bg_transaction"."operation_type" IS NOT NULL OR "sps_bg_transaction"."sender_id" <> "sps_bg_transaction"."recipient_id");
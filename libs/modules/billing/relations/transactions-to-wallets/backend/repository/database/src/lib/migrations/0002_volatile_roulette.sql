ALTER TABLE "sps_bg_transaction_wallet" RENAME COLUMN "sender_wallet_id" TO "wallet_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_transaction_id_unique";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_sender_wallet_id_sps_bg_wallet_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_recipient_wallet_id_sps_bg_wallet_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_provider_wallet_id_sps_bg_wallet_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_advance_recipient_wallet_id_sps_bg_wallet_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP CONSTRAINT "sps_bg_transaction_wallet_currency_id_sps_bg_currency_id_fk";
--> statement-breakpoint
DROP INDEX "sps_bg_transaction_sending_wallet";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" ADD COLUMN "variant" text DEFAULT 'sender' NOT NULL;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" ADD CONSTRAINT "sps_bg_transaction_wallet_wallet_id_sps_bg_wallet_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."sps_bg_wallet"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_wallet_parties" ON "sps_bg_transaction_wallet" USING btree ("transaction_id","variant");--> statement-breakpoint
CREATE INDEX "sps_bg_wallet_transactions" ON "sps_bg_transaction_wallet" USING btree ("wallet_id");--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP COLUMN "recipient_wallet_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP COLUMN "provider_wallet_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP COLUMN "advance_recipient_wallet_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_wallet" DROP COLUMN "currency_id";
ALTER TABLE "sps_ee_store_wallet" DROP CONSTRAINT "sps_ee_store_wallet_currency_id_sps_bg_currency_id_fk";
--> statement-breakpoint
DROP INDEX "sps_ee_store_wallet_assignment";--> statement-breakpoint
CREATE INDEX "sps_ee_store_wallet_assignment" ON "sps_ee_store_wallet" USING btree ("store_id","variant");--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet" DROP COLUMN "currency_id";
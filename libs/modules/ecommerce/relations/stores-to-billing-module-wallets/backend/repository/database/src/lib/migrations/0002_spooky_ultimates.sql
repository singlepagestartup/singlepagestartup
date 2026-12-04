ALTER TABLE "sps_ee_store_wallet" DROP CONSTRAINT "sps_ee_store_wallet_currency";--> statement-breakpoint
DROP INDEX "sps_ee_servicing_wallet_active";--> statement-breakpoint
DROP INDEX "sps_ee_store_wallet_role_active";--> statement-breakpoint
CREATE INDEX "sps_ee_store_wallet_servicing" ON "sps_ee_store_wallet" USING btree ("wallet_id","variant");--> statement-breakpoint
CREATE INDEX "sps_ee_store_wallet_assignment" ON "sps_ee_store_wallet" USING btree ("store_id","variant","currency_id");--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet" DROP COLUMN "role";
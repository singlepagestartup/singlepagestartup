ALTER TABLE "sps_bg_transaction_settlement" RENAME COLUMN "settlement_transaction_id" TO "source_transaction_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" RENAME COLUMN "reservation_transaction_id" TO "target_transaction_id";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" DROP CONSTRAINT "sps_bg_transaction_settlement_settlement_transaction_id_sps_bg_transaction_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" DROP CONSTRAINT "sps_bg_transaction_settlement_reservation_transaction_id_sps_bg_transaction_id_fk";
--> statement-breakpoint
DROP INDEX "sps_bg_transaction_reservation";--> statement-breakpoint
DROP INDEX "sps_bg_settlement_transaction";--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD COLUMN "order_index" integer;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD CONSTRAINT "sps_bg_transaction_settlement_source_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("source_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD CONSTRAINT "sps_bg_transaction_settlement_target_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("target_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_target" ON "sps_bg_transaction_settlement" USING btree ("target_transaction_id");--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_source" ON "sps_bg_transaction_settlement" USING btree ("source_transaction_id");
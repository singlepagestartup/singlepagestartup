DROP INDEX "cm_funnels_to_offers_pair";--> statement-breakpoint
DROP INDEX "cm_funnels_to_offers_offer";--> statement-breakpoint
ALTER TABLE "sps_cm_funnels_to_offers" ADD COLUMN "deleted_at" timestamp (3) with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_funnels_to_offers_pair" ON "sps_cm_funnels_to_offers" USING btree ("funnel_id","offer_id") WHERE "sps_cm_funnels_to_offers"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "cm_funnels_to_offers_offer" ON "sps_cm_funnels_to_offers" USING btree ("offer_id") WHERE "sps_cm_funnels_to_offers"."deleted_at" is null;
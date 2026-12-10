DROP INDEX "cm_funnels_to_offers_offer";--> statement-breakpoint
CREATE UNIQUE INDEX "cm_funnels_to_offers_offer" ON "sps_cm_funnels_to_offers" USING btree ("offer_id");
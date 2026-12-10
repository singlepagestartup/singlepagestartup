ALTER TABLE "sps_ee_offers_to_offers" RENAME TO "sps_ee_ss_to_ps_to_ss_to_ps_d48";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" RENAME COLUMN "source_offer_id" TO "source_ss_to_ps_id";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" RENAME COLUMN "target_offer_id" TO "target_ss_to_ps_id";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" DROP CONSTRAINT "different_offers";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" DROP CONSTRAINT "offer_link_variant";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" DROP CONSTRAINT "offer_link_recurrence";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" DROP CONSTRAINT "sps_ee_offers_to_offers_source_offer_id_sps_ee_ss_to_ps_vn7_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" DROP CONSTRAINT "sps_ee_offers_to_offers_target_offer_id_sps_ee_ss_to_ps_vn7_id_fk";
--> statement-breakpoint
DROP INDEX "ee_offer_link_target";--> statement-breakpoint
DROP INDEX "ee_offer_fulfiller";--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" ADD CONSTRAINT "ee_stores_to_products_link_source_fk" FOREIGN KEY ("source_ss_to_ps_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" ADD CONSTRAINT "ee_stores_to_products_link_target_fk" FOREIGN KEY ("target_ss_to_ps_id") REFERENCES "public"."sps_ee_ss_to_ps_vn7"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ee_stores_to_products_link_target" ON "sps_ee_ss_to_ps_to_ss_to_ps_d48" USING btree ("source_ss_to_ps_id","variant","target_ss_to_ps_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ee_stores_to_products_fulfiller" ON "sps_ee_ss_to_ps_to_ss_to_ps_d48" USING btree ("source_ss_to_ps_id") WHERE "sps_ee_ss_to_ps_to_ss_to_ps_d48"."variant" = 'fulfilled-by';--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" ADD CONSTRAINT "different_stores_to_products" CHECK ("sps_ee_ss_to_ps_to_ss_to_ps_d48"."source_ss_to_ps_id" <> "sps_ee_ss_to_ps_to_ss_to_ps_d48"."target_ss_to_ps_id");--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" ADD CONSTRAINT "stores_to_products_link_variant" CHECK ("sps_ee_ss_to_ps_to_ss_to_ps_d48"."variant" in ('delivery', 'add-on', 'fulfilled-by'));--> statement-breakpoint
ALTER TABLE "sps_ee_ss_to_ps_to_ss_to_ps_d48" ADD CONSTRAINT "stores_to_products_link_recurrence" CHECK ("sps_ee_ss_to_ps_to_ss_to_ps_d48"."recurrence" in ('first', 'each'));
ALTER TABLE "sps_cm_funnel" DROP CONSTRAINT "cm_funnel_slug_format";--> statement-breakpoint
DROP INDEX "cm_funnel_store_updated";--> statement-breakpoint
DROP INDEX "cm_funnel_store_kind";--> statement-breakpoint
DROP INDEX "cm_funnel_store_slug";--> statement-breakpoint
ALTER TABLE "sps_cm_funnel" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "sps_cm_funnel" DROP COLUMN "slug";
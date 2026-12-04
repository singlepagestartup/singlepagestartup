ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP CONSTRAINT "sl_profile_source_specification_required_scope";--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP CONSTRAINT "sl_ps_to_ke_me_ss_gch_store_id_sps_ee_store_id_fk";
--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP CONSTRAINT "sl_ps_to_ke_me_ss_gch_offer_id_sps_ee_ss_to_ps_vn7_id_fk";
--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP CONSTRAINT "sl_ps_to_ke_me_ss_gch_project_id_sl_thread_id_fk";
--> statement-breakpoint
DROP INDEX "sl_profile_source_scope";--> statement-breakpoint
DROP INDEX "sl_profile_source_specification_scope";--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP COLUMN "offer_id";--> statement-breakpoint
ALTER TABLE "sl_ps_to_ke_me_ss_gch" DROP COLUMN "project_id";
ALTER TABLE "sps_ee_os_to_ps_d4c" DROP CONSTRAINT "sps_ee_os_to_ps_d4c_offer_id_sps_ee_ss_to_ps_vn7_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_ps_d4c" DROP CONSTRAINT "sps_ee_os_to_ps_d4c_parent_line_id_sps_ee_os_to_ps_d4c_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_ps_d4c" DROP COLUMN "offer_id";--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_ps_d4c" DROP COLUMN "parent_line_id";
ALTER TABLE "sps_ee_os_to_bg_me_pt_is_cvb" DROP CONSTRAINT "sps_ee_os_to_bg_me_pt_is_cvb_order_line_id_sps_ee_os_to_ps_d4c_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_bg_me_pt_is_cvb" DROP CONSTRAINT "sps_ee_os_to_bg_me_pt_is_cvb_offer_id_sps_ee_ss_to_ps_vn7_id_fk";
--> statement-breakpoint
DROP INDEX "sps_ee_payment_attempt_order_line_unique";--> statement-breakpoint
DROP INDEX "sps_ee_offer_reservation_status";--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_bg_me_pt_is_cvb" DROP COLUMN "order_line_id";--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_bg_me_pt_is_cvb" DROP COLUMN "offer_id";
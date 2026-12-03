ALTER TABLE "sps_ee_os_to_fe_se_me_fs_b06" DROP CONSTRAINT "sps_ee_os_to_fe_se_me_fs_b06_private_receipt_file_id_sps_f_s_file_id_fk";
--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_fe_se_me_fs_b06" DROP COLUMN "private_receipt_file_id";--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_fe_se_me_fs_b06" DROP COLUMN "legacy_receipt_location";--> statement-breakpoint
ALTER TABLE "sps_ee_os_to_fe_se_me_fs_b06" DROP COLUMN "legacy_receipt_revoked_at";
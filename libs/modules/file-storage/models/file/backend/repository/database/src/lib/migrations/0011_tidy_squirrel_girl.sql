ALTER TABLE "sps_f_s_file" ALTER COLUMN "alt" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "sps_f_s_file" DROP COLUMN "alt_legacy";
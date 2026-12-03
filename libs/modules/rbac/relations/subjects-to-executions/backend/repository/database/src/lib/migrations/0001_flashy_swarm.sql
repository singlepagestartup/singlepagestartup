ALTER TABLE "sps_rc_subject_execution" DROP CONSTRAINT "rc_execution_subject_role_check";--> statement-breakpoint
DROP INDEX "rc_execution_subject_role";--> statement-breakpoint
DROP INDEX "rc_execution_origin_subject";--> statement-breakpoint
ALTER TABLE "sps_rc_subject_execution" ALTER COLUMN "variant" SET DEFAULT 'default';--> statement-breakpoint
CREATE INDEX "rc_execution_subject_roles" ON "sps_rc_subject_execution" USING btree ("execution_id","variant");
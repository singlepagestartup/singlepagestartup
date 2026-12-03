DROP INDEX "rc_execution_stage_pair";--> statement-breakpoint
DROP INDEX "rc_execution_origin_stage";--> statement-breakpoint
ALTER TABLE "sps_rc_execution_task_stage" ADD COLUMN "variant" text DEFAULT 'stage' NOT NULL;--> statement-breakpoint
CREATE INDEX "rc_execution_stages" ON "sps_rc_execution_task_stage" USING btree ("execution_id");
CREATE TABLE "sps_rc_subject_work_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"work_attempt_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"variant" text NOT NULL,
	"origin" boolean DEFAULT false NOT NULL,
	CONSTRAINT "rc_work_attempt_subject_role_check" CHECK ("sps_rc_subject_work_attempt"."variant" in ('requester','executor'))
);
--> statement-breakpoint
ALTER TABLE "sps_rc_subject_work_attempt" ADD CONSTRAINT "sps_rc_subject_work_attempt_work_attempt_id_sps_rc_work_attempt_id_fk" FOREIGN KEY ("work_attempt_id") REFERENCES "public"."sps_rc_work_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_work_attempt" ADD CONSTRAINT "sps_rc_subject_work_attempt_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_work_attempt_subject_role" ON "sps_rc_subject_work_attempt" USING btree ("work_attempt_id","subject_id","variant");--> statement-breakpoint
CREATE UNIQUE INDEX "rc_work_attempt_origin_subject" ON "sps_rc_subject_work_attempt" USING btree ("work_attempt_id","variant") WHERE "sps_rc_subject_work_attempt"."origin";--> statement-breakpoint
CREATE INDEX "rc_subject_work_attempts" ON "sps_rc_subject_work_attempt" USING btree ("subject_id","variant");
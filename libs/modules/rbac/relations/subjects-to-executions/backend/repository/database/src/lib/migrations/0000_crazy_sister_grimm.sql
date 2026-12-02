CREATE TABLE "sps_rc_subject_execution" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"execution_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"variant" text NOT NULL,
	"origin" boolean DEFAULT false NOT NULL,
	CONSTRAINT "rc_execution_subject_role_check" CHECK ("sps_rc_subject_execution"."variant" in ('requester','executor'))
);
--> statement-breakpoint
ALTER TABLE "sps_rc_subject_execution" ADD CONSTRAINT "rc_subject_execution_execution_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."sps_rc_execution"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_rc_subject_execution" ADD CONSTRAINT "rc_subject_execution_subject_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_execution_subject_role" ON "sps_rc_subject_execution" USING btree ("execution_id","subject_id","variant");--> statement-breakpoint
CREATE UNIQUE INDEX "rc_execution_origin_subject" ON "sps_rc_subject_execution" USING btree ("execution_id","variant") WHERE "sps_rc_subject_execution"."origin";--> statement-breakpoint
CREATE INDEX "rc_subject_executions" ON "sps_rc_subject_execution" USING btree ("subject_id","variant");
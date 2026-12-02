CREATE TABLE "sps_rc_work_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"source_versions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"step_key" text DEFAULT 'reply' NOT NULL,
	"request_digest" text,
	"publication_id" uuid,
	"assignment_revision" integer NOT NULL,
	"capability" text NOT NULL,
	"currency_id" uuid NOT NULL,
	"provider_connection_id" uuid,
	"provider_identity_id" uuid,
	"credential_version" uuid,
	"provider_mode" text DEFAULT 'identity' NOT NULL,
	"provider" text NOT NULL,
	"external_account" text NOT NULL,
	"model" text NOT NULL,
	"terms" jsonb NOT NULL,
	"maximum" numeric(44, 18) NOT NULL,
	"budget" jsonb,
	"state" text NOT NULL,
	"result" jsonb,
	"provider_request_id" text
);
--> statement-breakpoint
CREATE INDEX "rc_work_recovery" ON "sps_rc_work_attempt" USING btree ("state","updated_at");
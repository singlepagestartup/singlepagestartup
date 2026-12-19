CREATE TABLE "sps_h_page_indexing_document" (
	"origin" text NOT NULL,
	"pathname" text NOT NULL,
	"observed_hash" text,
	"reference_hash" text,
	"baseline_pending" boolean NOT NULL,
	"scan_id" uuid NOT NULL,
	CONSTRAINT "sps_h_page_indexing_document_origin_pathname_pk" PRIMARY KEY("origin","pathname")
);
--> statement-breakpoint
CREATE TABLE "sps_h_page_indexing_scan" (
	"origin" text PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"baselined" boolean DEFAULT false NOT NULL,
	"scheduled_date" text,
	"lease_id" uuid,
	"lease_until" timestamp with time zone,
	"retry_at" timestamp with time zone,
	"summary" jsonb
);

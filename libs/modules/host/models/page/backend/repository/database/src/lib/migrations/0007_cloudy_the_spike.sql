CREATE TABLE "sps_h_page_search_document" (
	"pathname" text NOT NULL,
	"language" text NOT NULL,
	"title_terms" text[] NOT NULL,
	"path_terms" text[] NOT NULL,
	"body_terms" text[] NOT NULL,
	"terms" text[] GENERATED ALWAYS AS (title_terms || path_terms || body_terms) STORED,
	"scan_id" uuid NOT NULL,
	CONSTRAINT "sps_h_page_search_document_language_pathname_pk" PRIMARY KEY("language","pathname")
);
--> statement-breakpoint
CREATE TABLE "sps_h_page_search_scan" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"scan_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"cursor" jsonb,
	"failed" boolean DEFAULT false NOT NULL,
	"partial" boolean DEFAULT true NOT NULL,
	"next_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_id" uuid,
	"lease_until" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "sps_h_page_search_terms" ON "sps_h_page_search_document" USING gin ("terms");
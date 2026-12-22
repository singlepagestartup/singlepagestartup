CREATE SCHEMA "sps_diagnostics";
--> statement-breakpoint
CREATE TABLE "sps_diagnostics"."cleanup" (
	"source" text PRIMARY KEY NOT NULL,
	"last_purge_at" timestamp with time zone NOT NULL,
	"deleted" integer NOT NULL,
	"oldest_expired_age_ms" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sps_diagnostics"."delivery" (
	"source" text NOT NULL,
	"stream" text NOT NULL,
	"cursor" text,
	"started_at" timestamp with time zone NOT NULL,
	"last_delivery_at" timestamp with time zone NOT NULL,
	"gap_at" timestamp with time zone,
	CONSTRAINT "delivery_source_stream_pk" PRIMARY KEY("source","stream")
);
--> statement-breakpoint
CREATE TABLE "sps_diagnostics"."event" (
	"source" text NOT NULL,
	"event_id" uuid NOT NULL,
	"occurred_at" timestamp (3) with time zone NOT NULL,
	"event" text NOT NULL,
	"method" text,
	"route" text,
	"status" integer,
	"request_id" uuid,
	"subject_id" uuid,
	"summary" text NOT NULL,
	"record" jsonb NOT NULL,
	CONSTRAINT "event_source_event_id_pk" PRIMARY KEY("source","event_id")
);
--> statement-breakpoint
CREATE INDEX "diagnostics_event_time" ON "sps_diagnostics"."event" USING btree ("source","occurred_at","event_id");--> statement-breakpoint
CREATE INDEX "diagnostics_event_request_time" ON "sps_diagnostics"."event" USING btree ("source","request_id","occurred_at","event_id") WHERE "sps_diagnostics"."event"."request_id" is not null;--> statement-breakpoint
CREATE INDEX "diagnostics_event_subject_time" ON "sps_diagnostics"."event" USING btree ("source","subject_id","occurred_at","event_id") WHERE "sps_diagnostics"."event"."subject_id" is not null;
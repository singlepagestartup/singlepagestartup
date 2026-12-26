CREATE SCHEMA "sps_transfer";
--> statement-breakpoint
CREATE TABLE "sps_transfer"."record" (
	"source" text NOT NULL,
	"resource" text NOT NULL,
	"source_id" text NOT NULL,
	"local_id" text NOT NULL,
	"version" timestamp (3) with time zone NOT NULL,
	"fingerprint" text NOT NULL,
	CONSTRAINT "record_source_resource_source_id_pk" PRIMARY KEY("source","resource","source_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "transfer_local_record" ON "sps_transfer"."record" USING btree ("resource","local_id","source");
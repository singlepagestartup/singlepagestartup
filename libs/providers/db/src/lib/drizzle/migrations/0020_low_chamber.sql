CREATE TABLE "sps_transfer"."cascade_deletion" (
	"resource" text NOT NULL,
	"local_id" text NOT NULL,
	"operation" uuid NOT NULL,
	"position" integer NOT NULL,
	"deleted_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "cascade_deletion_resource_local_id_pk" PRIMARY KEY("resource","local_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "cascade_deletion_order" ON "sps_transfer"."cascade_deletion" USING btree ("operation","position");
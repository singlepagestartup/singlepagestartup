CREATE TABLE "rc_subject_to_file_storage_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'owner' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"class_name" text,
	"subject_id" uuid NOT NULL,
	"file_storage_file_id" uuid NOT NULL,
	CONSTRAINT "rc_private_file_owner_variant" CHECK ("rc_subject_to_file_storage_file"."variant" = 'owner')
);
--> statement-breakpoint
ALTER TABLE "rc_subject_to_file_storage_file" ADD CONSTRAINT "rc_subject_to_file_storage_file_subject_id_sps_rc_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."sps_rc_subject"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rc_subject_to_file_storage_file" ADD CONSTRAINT "rc_subject_to_file_storage_file_file_storage_file_id_sps_f_s_file_id_fk" FOREIGN KEY ("file_storage_file_id") REFERENCES "public"."sps_f_s_file"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rc_private_file_owner" ON "rc_subject_to_file_storage_file" USING btree ("file_storage_file_id");--> statement-breakpoint
CREATE INDEX "rc_subject_private_files" ON "rc_subject_to_file_storage_file" USING btree ("subject_id");
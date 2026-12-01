CREATE TABLE "sps_ee_store_wallet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"variant" text DEFAULT 'default' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"class_name" text,
	"store_id" uuid NOT NULL,
	"wallet_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"role" text NOT NULL,
	"currency_id" uuid,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	CONSTRAINT "sps_ee_store_wallet_currency" CHECK (("sps_ee_store_wallet"."role"='servicing') = ("sps_ee_store_wallet"."currency_id" is null))
);
--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet" ADD CONSTRAINT "sps_ee_store_wallet_store_id_sps_ee_store_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."sps_ee_store"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet" ADD CONSTRAINT "sps_ee_store_wallet_wallet_id_sps_bg_wallet_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."sps_bg_wallet"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_ee_store_wallet" ADD CONSTRAINT "sps_ee_store_wallet_currency_id_sps_bg_currency_id_fk" FOREIGN KEY ("currency_id") REFERENCES "public"."sps_bg_currency"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_ee_servicing_wallet_active" ON "sps_ee_store_wallet" USING btree ("wallet_id") WHERE "sps_ee_store_wallet"."role"='servicing' and "sps_ee_store_wallet"."ends_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "sps_ee_store_wallet_role_active" ON "sps_ee_store_wallet" USING btree ("store_id","role","currency_id") WHERE "sps_ee_store_wallet"."role"<>'servicing' and "sps_ee_store_wallet"."ends_at" is null;
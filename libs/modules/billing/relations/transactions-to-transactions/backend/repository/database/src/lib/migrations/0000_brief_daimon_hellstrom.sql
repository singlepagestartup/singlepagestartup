CREATE TABLE "sps_bg_transaction_settlement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settlement_transaction_id" uuid NOT NULL,
	"reservation_transaction_id" uuid NOT NULL,
	CONSTRAINT "sps_bg_transaction_settlement_settlement_transaction_id_unique" UNIQUE("settlement_transaction_id"),
	CONSTRAINT "sps_bg_distinct_settlement" CHECK ("sps_bg_transaction_settlement"."settlement_transaction_id"<>"sps_bg_transaction_settlement"."reservation_transaction_id")
);
--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD CONSTRAINT "sps_bg_transaction_settlement_settlement_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("settlement_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sps_bg_transaction_settlement" ADD CONSTRAINT "sps_bg_transaction_settlement_reservation_transaction_id_sps_bg_transaction_id_fk" FOREIGN KEY ("reservation_transaction_id") REFERENCES "public"."sps_bg_transaction"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sps_bg_transaction_reservation" ON "sps_bg_transaction_settlement" USING btree ("reservation_transaction_id");
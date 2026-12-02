ALTER TABLE "sps_agent_work_attempt" DROP CONSTRAINT "sps_agent_work_attempt_billing_reservation_id_unique";--> statement-breakpoint
ALTER TABLE "sps_agent_work_attempt" DROP COLUMN "billing_reservation_id";--> statement-breakpoint
ALTER TABLE "sps_agent_work_attempt" DROP COLUMN "work_receipt_id";--> statement-breakpoint
ALTER TABLE "sps_agent_work_attempt" DROP COLUMN "expense_receipt_id";
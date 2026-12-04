ALTER TABLE "sps_rc_execution_transaction" DROP CONSTRAINT "rc_execution_transaction_role_check";--> statement-breakpoint
DROP INDEX "rc_execution_transaction_role";--> statement-breakpoint
DROP INDEX "rc_transaction_execution_role";--> statement-breakpoint
ALTER TABLE "sps_rc_execution_transaction" ALTER COLUMN "variant" SET DEFAULT 'default';--> statement-breakpoint
CREATE INDEX "rc_execution_transactions" ON "sps_rc_execution_transaction" USING btree ("execution_id","variant");--> statement-breakpoint
CREATE INDEX "rc_transaction_executions" ON "sps_rc_execution_transaction" USING btree ("billing_module_transaction_id","variant");
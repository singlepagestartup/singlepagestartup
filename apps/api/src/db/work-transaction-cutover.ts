import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";

const db = getDrizzle({});

try {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended('sps.work-transaction-cutover', 0))`,
    );
    // The generated journals, data copy and removal of the old columns share this transaction.
    const dialect = new PgDialect();
    const session = {
      execute: tx.execute.bind(tx),
      all: tx.execute.bind(tx),
      transaction: tx.transaction.bind(tx),
    } as unknown as Parameters<PgDialect["migrate"]>[1];
    const generated = async (
      entity: string,
      table: string,
      through: number,
    ) => {
      const config = {
        migrationsFolder: resolve(
          __dirname,
          "../../../../libs/modules",
          entity,
          "backend/repository/database/src/lib/migrations",
        ),
        migrationsTable: table,
      };
      const migrations = readMigrationFiles(config);
      await dialect.migrate(migrations.slice(0, through + 1), session, config);
    };

    if (process.argv[2] === "agent") {
      await generated("agent/models/work-attempt", "sps_agent_work_attempt", 5);
      const [ledger] = await tx.execute(sql`SELECT
        to_regclass('public.sps_rc_subject_transaction') IS NOT NULL AND
        to_regclass('public.sps_cm_task_transaction') IS NOT NULL AND
        to_regclass('public.sps_bg_transaction') IS NOT NULL AS ready`);
      if (!ledger.ready) {
        const [funded] = await tx.execute(
          sql`SELECT id FROM sps_agent_work_attempt WHERE maximum>0 LIMIT 1`,
        );
        if (funded) {
          throw new Error(
            "Migrate work transactions before linking funded Agent attempts",
          );
        }
        return;
      }
      await tx.execute(sql`LOCK TABLE sps_agent_work_attempt, sps_rc_subject_transaction,
        sps_cm_task_transaction, sps_bg_transaction IN SHARE ROW EXCLUSIVE MODE`);
      // Resolve only a store-scoped work reservation for the same task. An existing link must agree.
      const [unmatched] =
        await tx.execute(sql`SELECT a.id FROM sps_agent_work_attempt a
        LEFT JOIN sps_rc_subject_transaction s ON s.store_id=a.store_id AND
          ((a.billing_reservation_id IS NOT NULL AND s.transaction_id=a.billing_reservation_id)
          OR (a.billing_reservation_id IS NULL AND s.operation_key='work:'||a.id::text))
        LEFT JOIN sps_bg_transaction t ON t.id=s.transaction_id AND t.kind='reserve' AND t.purpose='agent-work'
        LEFT JOIN sps_cm_task_transaction c ON c.transaction_id=t.id AND c.task_id=a.task_id
        WHERE a.maximum>0 AND (t.id IS NULL OR c.id IS NULL OR s.provider_work IS NULL) LIMIT 1`);
      if (unmatched) {
        throw new Error(
          "Funded Agent attempt has no matching work reservation: " +
            unmatched.id,
        );
      }
      await tx.execute(sql`UPDATE sps_agent_work_attempt a SET billing_reservation_id=s.transaction_id
        FROM sps_rc_subject_transaction s
        WHERE a.maximum>0 AND a.billing_reservation_id IS NULL AND s.store_id=a.store_id AND s.operation_key='work:'||a.id::text`);
      // Reject missing, contradictory or unrepresentable historical values before removing any field.
      const [conflict] =
        await tx.execute(sql`SELECT s.transaction_id FROM sps_rc_subject_transaction s
        LEFT JOIN sps_agent_work_attempt a ON a.billing_reservation_id=s.transaction_id
        WHERE s.provider_work IS NOT NULL AND (a.id IS NULL OR a.maximum<=0 OR a.store_id<>s.store_id OR (
          s.provider_work ?| ARRAY['attemptId','stepKey','eventId','publicationId'] AND (
            s.operation_key <> 'work:'||a.id::text OR
            s.provider_work <> ((s.provider_work - ARRAY['attemptId','stepKey','eventId','publicationId']) ||
            jsonb_strip_nulls(jsonb_build_object('attemptId',a.id,'stepKey',a.step_key,'eventId',a.event_id,'publicationId',a.publication_id)))
          ))) LIMIT 1`);
      if (conflict) {
        throw new Error(
          "Provider history conflicts with its Agent attempt: " +
            conflict.transaction_id,
        );
      }
      await tx.execute(sql`UPDATE sps_rc_subject_transaction SET provider_work =
        provider_work - ARRAY['attemptId','stepKey','eventId','publicationId']
        WHERE provider_work ?| ARRAY['attemptId','stepKey','eventId','publicationId']`);
      return;
    }
    const [legacy] = await tx.execute(sql`SELECT EXISTS (
      SELECT FROM information_schema.columns WHERE table_schema='public'
        AND table_name='sps_bg_transaction' AND column_name='task_id') AS present`);
    if (!legacy.present) {
      return;
    }
    await tx.execute(
      sql`LOCK TABLE sps_bg_transaction IN ACCESS EXCLUSIVE MODE`,
    );
    await generated("billing/models/transaction", "sps_bg_transaction", 4);
    const [draft] = await tx.execute(
      sql`SELECT id FROM sps_bg_transaction WHERE wallet_posting IS NOT NULL LIMIT 1`,
    );
    if (draft) {
      throw new Error(
        "Found a pre-release commercial receipt. Preserve its accepted order terms before migrating: " +
          draft.id,
      );
    }
    await generated(
      "crm/relations/tasks-to-billing-module-transactions",
      "sps_cm_task_transaction",
      0,
    );
    await generated(
      "rbac/relations/subjects-to-billing-module-transactions",
      "sps_rc_subject_transaction",
      0,
    );
    await tx.execute(sql`INSERT INTO sps_cm_task_transaction
      (id, transaction_id, created_at, updated_at, task_id, stage_id, event_id, budget, run_budget)
      SELECT id,id,created_at,updated_at,task_id,stage_id,event_id,budget,run_budget FROM sps_bg_transaction`);
    await tx.execute(sql`INSERT INTO sps_rc_subject_transaction
      (id, transaction_id, created_at, updated_at, store_id, actor_id, sender_id, recipient_id, advance_recipient_id,
       settlement_provider_subject_id, operation_key, provider_work, work_funding)
      SELECT id,id,created_at,updated_at,store_id,actor_id,sender_id,recipient_id,advance_recipient_id,
        (settlement->>'providerSubjectId')::uuid,operation_key,provider_work,
        CASE WHEN work_funding IS NOT NULL THEN jsonb_strip_nulls(jsonb_build_object(
          'payer',work_funding->>'payer','providerSubjectId',work_funding->'provider'->>'subjectId',
          'assignmentId',work_funding->>'assignmentId','orderId',work_funding->>'orderId')) END FROM sps_bg_transaction`);
    await tx.execute(sql`UPDATE sps_bg_transaction SET provider_wallet_id=(work_funding->'provider'->>'walletId')::uuid,
      funding_precision=CASE WHEN kind='reserve' THEN coalesce((work_funding->>'precision')::int,
        greatest(12,scale(trim_scale(budget)),scale(trim_scale(run_budget)))) END, settlement=settlement-'providerSubjectId'`);
    await generated("billing/models/transaction", "sps_bg_transaction", 5);
    await tx.execute(
      sql`UPDATE sps_bg_transaction SET operation_key=NULL WHERE operation_key IS NOT NULL`,
    );
  });
} finally {
  await getPostgresClient().end();
}

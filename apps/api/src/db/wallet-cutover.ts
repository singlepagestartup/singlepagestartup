import "../../env";
import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";

const money = z.string().regex(/^-?\d+(\.\d+)?$/);
const payment = z.object({ id: z.uuid(), status: z.string(), amount: money });
// Include the original operands and normalize numeric scale across schema versions.
const ledgerGroups = [
  {
    table: "sps_bg_currency",
    fields: sql`id, slug, to_jsonb(src)->>'minor_unit_digits'`,
  },
  {
    table: "sps_rc_subject_wallet",
    fields: sql`id, subject_id, wallet_id, variant`,
  },
  {
    table: "sps_bg_wallet_currency",
    fields: sql`id, wallet_id, currency_id, trim_scale(amount)`,
  },
  {
    table: "sps_bg_transaction",
    fields: sql`id, store_id, task_id, actor_id, sender_id, recipient_id, currency_id, operation_key, reservation_id, purpose, kind, state, trim_scale(amount), trim_scale(advance_amount), advance_recipient_id, trim_scale(budget), trim_scale(run_budget), provider_work, settlement`,
  },
  {
    table: "sps_bg_transaction_wallet",
    fields: sql`id, transaction_id, sender_wallet_id, recipient_wallet_id, advance_recipient_wallet_id, currency_id`,
  },
  { table: "sps_ee_os_to_ps_d4c", fields: sql`id, or_id, pt_id, quantity` },
  { table: "sps_ee_store_wallet", fields: sql`id`, startsEmpty: true },
];
const fingerprint = z.object({
  count: z.string(),
  checksum: z.string().nullable(),
});
const snapshot = z.object({
  version: z.literal(1),
  ledger: z.record(z.string(), fingerprint).optional(),
  database: z.string(),
  wallets: z.array(
    z.object({ subjectId: z.uuid(), currencyId: z.uuid(), amount: money }),
  ),
  invoices: z.array(payment),
  paymentIntents: z.array(payment),
  stores: z.array(z.object({ id: z.uuid() })),
  receiptLinks: z.array(z.object({ orderId: z.uuid(), fileId: z.uuid() })),
});

async function readSnapshot() {
  return getDrizzle({}).transaction(
    async (tx) => {
      const [database] = await tx.execute<{ name: string }>(
        sql`select current_database() as name`,
      );
      // Read only columns already present on installations that predate work attempts.
      const [view] = await tx.execute(
        sql`SELECT to_regclass('public.sps_rc_subject_wallet_balance') IS NOT NULL AS installed`,
      );
      const table = view.installed
        ? "sps_rc_subject_wallet_balance"
        : "sps_rc_ss_to_bg_me_cs_vvd";
      const wallets = [
        ...(await tx.execute(sql`SELECT st_id AS "subjectId", bg_me_cy_id AS "currencyId",
        trim_scale(sum(amount::numeric))::text AS amount FROM ${sql.identifier(table)}
        GROUP BY st_id, bg_me_cy_id ORDER BY st_id, bg_me_cy_id`)),
      ];
      const invoices = await tx
        .select({
          id: Invoice.id,
          status: Invoice.status,
          amount: sql<string>`trim_scale(${Invoice.amount})::text`,
        })
        .from(Invoice)
        .orderBy(Invoice.id);
      const paymentIntents = await tx
        .select({
          id: Intent.id,
          status: Intent.status,
          amount: sql<string>`trim_scale(${Intent.amount})::text`,
        })
        .from(Intent)
        .orderBy(Intent.id);
      const stores = await tx
        .select({ id: Store.id })
        .from(Store)
        .orderBy(Store.id);
      const receiptLinks = await tx
        .select({
          orderId: OrderFile.orderId,
          fileId: OrderFile.fileStorageModuleFileId,
        })
        .from(OrderFile)
        .where(eq(OrderFile.variant, "receipt-default"))
        .orderBy(OrderFile.orderId, OrderFile.fileStorageModuleFileId);
      const ledger: Record<string, z.infer<typeof fingerprint>> = {};
      for (const group of ledgerGroups) {
        const [exists] = await tx.execute(
          sql`SELECT to_regclass(${"public." + group.table}) IS NOT NULL AS installed`,
        );
        if (!exists.installed) {
          if (group.startsEmpty)
            ledger[group.table] = { count: "0", checksum: null };
          continue;
        }
        let source = sql`${sql.identifier(group.table)}`;
        if (group.table === "sps_bg_transaction") {
          const [legacy] = await tx.execute(sql`SELECT EXISTS (
            SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name='sps_bg_transaction' AND column_name='task_id'
          ) AS present`);
          if (!legacy.present) {
            const [attemptColumn] = await tx.execute(sql`SELECT EXISTS (
              SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name='sps_agent_work_attempt' AND column_name='billing_reservation_id'
            ) AS present`);
            const attempts = attemptColumn.present
              ? sql`LEFT JOIN sps_agent_work_attempt a ON a.billing_reservation_id=t.id`
              : sql``;
            const providerWork = attemptColumn.present
              ? sql`CASE WHEN a.id IS NULL OR s.provider_work IS NULL THEN s.provider_work ELSE
              s.provider_work || jsonb_strip_nulls(jsonb_build_object('attemptId',a.id,'stepKey',a.step_key,'eventId',a.event_id,'publicationId',a.publication_id)) END`
              : sql`s.provider_work`;
            source = sql`(SELECT t.id,s.store_id,c.task_id,s.actor_id,s.sender_id,s.recipient_id,t.currency_id,
              coalesce(s.operation_key,t.operation_key) AS operation_key,t.reservation_id,t.purpose,t.kind,t.state,t.amount,t.advance_amount,
              s.advance_recipient_id,c.budget,c.run_budget,${providerWork} AS provider_work,
              CASE WHEN s.settlement_provider_subject_id IS NULL THEN t.settlement ELSE
                t.settlement || jsonb_build_object('providerSubjectId',s.settlement_provider_subject_id) END AS settlement
              FROM sps_bg_transaction t LEFT JOIN sps_rc_subject_transaction s ON s.transaction_id=t.id
              LEFT JOIN sps_cm_task_transaction c ON c.transaction_id=t.id ${attempts})`;
          }
        }
        // One aggregate per table keeps the private manifest bounded for long histories.
        const [result] = await tx.execute(sql`
          SELECT count(*)::text AS count,
            bit_xor(('x' || md5(jsonb_build_array(${group.fields})::text))::bit(128))::text AS checksum
          FROM ${source} AS src
        `);
        ledger[group.table] = fingerprint.parse(result);
      }
      return snapshot.parse({
        ledger,
        version: 1,
        database: database.name,
        wallets,
        invoices,
        paymentIntents,
        stores,
        receiptLinks,
      });
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

async function main() {
  const [mode, file, ...extra] = process.argv.slice(2);
  if (
    (mode !== "prepare" && mode !== "verify") ||
    !file ||
    !isAbsolute(file) ||
    extra.length
  ) {
    throw new Error(
      "Usage: bun src/db/wallet-cutover.ts prepare|verify /absolute/private-manifest.json",
    );
  }
  const current = await readSnapshot();
  if (mode === "prepare") {
    await writeFile(file, JSON.stringify(current), { mode: 0o600, flag: "wx" });
    console.log(
      `Captured ${current.wallets.length} wallets, ${current.invoices.length} invoices, ${current.paymentIntents.length} payment intents, ${current.stores.length} stores and ${current.receiptLinks.length} linked receipts.`,
    );
    return;
  }
  const before = snapshot.parse(JSON.parse(await readFile(file, "utf8")));
  if (before.database !== current.database) {
    throw new Error("This snapshot belongs to a different database.");
  }
  let differences = 0;
  for (const group of [
    "wallets",
    "invoices",
    "paymentIntents",
    "stores",
    "receiptLinks",
  ] as const) {
    if (JSON.stringify(before[group]) !== JSON.stringify(current[group])) {
      differences++;
      console.error(
        `Review ${group} before reopening traffic. Saved rows: ${before[group].length}, current rows: ${current[group].length}.`,
      );
    }
  }
  for (const [table, saved] of Object.entries(before.ledger ?? {})) {
    const actual = current.ledger?.[table];
    if (actual?.count !== saved.count || actual?.checksum !== saved.checksum) {
      differences++;
      console.error(
        `Review ${table} before reopening traffic. Saved rows: ${saved.count}, current rows: ${actual?.count ?? "table missing"}.`,
      );
    }
  }
  if (differences) {
    process.exitCode = 1;
  } else {
    console.log(
      "Balances, payments, stores, receipt links and the ledger groups in the saved manifest match.",
    );
  }
}

try {
  await main();
} finally {
  await getPostgresClient().end();
}

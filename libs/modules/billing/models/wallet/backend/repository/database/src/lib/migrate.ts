import { getDrizzle } from "@sps/shared-backend-database-config";
import { balancePrecision } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database/src/lib/install-wallet-policy";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import { migrate } from "./config";

async function upgrade() {
  const db = getDrizzle({ schema: migrate.schema });
  const [previous] = await db.execute(sql`
    SELECT to_regclass('public.sps_bg_wallet_currency') AS balances,
      EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
        AND table_name='sps_bg_wallet' AND column_name='allowed_currency_ids') AS configured
  `);
  if (previous.configured) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE sps_bg_wallet IN ACCESS EXCLUSIVE MODE`);
      if (previous.balances) {
        await tx.execute(
          sql`LOCK TABLE sps_bg_wallet_currency IN ACCESS EXCLUSIVE MODE`,
        );
        // The released wallet stored allowed currencies before the first payment.
        // Keep existing balance IDs and separate historical top-ups intact.
        await tx.execute(balancePrecision);
        await tx.execute(sql`
          INSERT INTO sps_bg_wallet_currency (wallet_id, currency_id, amount)
          SELECT DISTINCT w.id, wanted.currency_id, 0
          FROM sps_bg_wallet w
          CROSS JOIN LATERAL unnest(w.allowed_currency_ids) wanted(currency_id)
          WHERE NOT EXISTS (
            SELECT FROM sps_bg_wallet_currency b
            WHERE b.wallet_id=w.id AND b.currency_id=wanted.currency_id AND b.deleted_at IS NULL
          )
        `);
        // A work reservation may predate the first payment to a participant.
        await tx.execute(sql`
          INSERT INTO sps_bg_wallet_currency (wallet_id, currency_id, amount)
          SELECT DISTINCT party.wallet_id, denomination.currency_id, 0
          FROM sps_bg_transaction t
          JOIN sps_bg_transaction_wallet party ON party.transaction_id=t.id
          JOIN sps_bg_transaction_currency denomination ON denomination.transaction_id=t.id
          JOIN sps_bg_wallet wallet ON wallet.id=party.wallet_id
          WHERE t.state='held' AND wallet.allowed_currency_ids IS NULL
            AND party.variant IN ('sender','recipient','provider','advance-recipient')
            AND denomination.variant='denomination'
            AND t.deleted_at IS NULL AND party.deleted_at IS NULL AND denomination.deleted_at IS NULL
            AND NOT EXISTS (
              SELECT FROM sps_bg_wallet_currency b WHERE b.wallet_id=party.wallet_id
              AND b.currency_id=denomination.currency_id AND b.deleted_at IS NULL
            )
        `);
        // A currency removed in the old UI could still have a zero balance row.
        const [conflict] = await tx.execute(sql`
          SELECT 1 FROM sps_bg_wallet_currency b JOIN sps_bg_wallet w ON w.id=b.wallet_id
          WHERE b.deleted_at IS NULL AND NOT (b.currency_id=ANY(w.allowed_currency_ids))
          GROUP BY b.wallet_id,b.currency_id HAVING sum(b.amount) <> 0 LIMIT 1
        `);
        if (conflict)
          throw new Error(
            "Cannot disconnect a funded wallet currency during migration",
          );
        await tx.execute(sql`
          UPDATE sps_bg_wallet_currency b SET deleted_at=now(), updated_at=now()
          FROM sps_bg_wallet w WHERE w.id=b.wallet_id AND b.deleted_at IS NULL
            AND NOT (b.currency_id=ANY(w.allowed_currency_ids))
        `);
      } else {
        const [configured] = await tx.execute(
          sql`SELECT 1 FROM sps_bg_wallet WHERE allowed_currency_ids IS NOT NULL LIMIT 1`,
        );
        if (configured)
          throw new Error(
            "Wallet currency relations must be installed before upgrading configured wallets",
          );
      }
      // Apply the generated column removal in the same transaction as the copy.
      const session = tx._.session as unknown as Parameters<
        PgDialect["migrate"]
      >[1];
      await new PgDialect().migrate(
        readMigrationFiles(migrate).slice(0, 5),
        session,
        migrate,
      );
    });
  }
  await migrate.migrate();
}

upgrade().catch((error) => {
  console.error(error);
  process.exit(1);
});

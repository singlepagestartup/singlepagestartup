import "reflect-metadata";
import Decimal from "decimal.js";
import { and, asc, eq, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Precision and policy changes must also be safe for balances restored later.
  async balanceDigits(currencyId: string, walletId?: string) {
    await this.trackRead();
    const [row] = await this.db
      .select({
        digits: sql<number>`coalesce(max(scale(trim_scale(${Table.amount}))),0)::integer`,
      })
      .from(Table)
      .where(
        and(
          eq(Table.currencyId, currencyId),
          walletId ? eq(Table.walletId, walletId) : undefined,
        ),
      );
    return row.digits;
  }

  async nonzeroCurrencies(walletId: string) {
    await this.trackRead({
      and: [{ column: "walletId", method: "eq", value: walletId }],
    });
    return this.db
      .select({ currencyId: Table.currencyId })
      .from(Table)
      .where(eq(Table.walletId, walletId))
      .groupBy(Table.currencyId)
      .having(sql`SUM(${Table.amount}) <> 0`);
  }

  // Caller holds the logical wallet/currency lock, including on first use.
  async applyDelta(walletId: string, currencyId: string, delta: string) {
    await this.trackRead({
      and: [{ column: "walletId", method: "eq", value: walletId }],
    });
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.walletId, walletId),
          eq(Table.currencyId, currencyId),
        ),
      )
      .orderBy(asc(Table.id))
      .limit(1)
      .for("update");
    if (!row) {
      // The wallet lock serializes first credits, including concurrent deposits.
      if (!new Decimal(delta).gt(0)) {
        throw new Error(
          "Validation error. Cannot debit an unconnected currency",
        );
      }
      await this.db
        .insert(Table)
        .values({ walletId, currencyId, amount: delta });
      return;
    }
    await this.db
      .update(Table)
      .set({
        amount: sql`${Table.amount} + ${delta}::numeric`,
        updatedAt: new Date(),
      })
      .where(and(activeRecord(Table), eq(Table.id, row.id)));
  }
}

import "reflect-metadata";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";

import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockWallets(ids: string[]) {
    await trackRepositoryRead(Wallet, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const wallets = await this.db
      .select()
      .from(Wallet)
      .where(and(activeRecord(Wallet), inArray(Wallet.id, ids)))
      .orderBy(asc(Wallet.id))
      .for("update");
    if (wallets.length !== new Set(ids).size) {
      throw new Error("Not found. Wallet");
    }
    return wallets;
  }

  async lockCurrencies(ids: string[]) {
    await trackRepositoryRead(Currency, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const currencies = await this.db
      .select()
      .from(Currency)
      .where(and(activeRecord(Currency), inArray(Currency.id, ids)))
      .orderBy(asc(Currency.id))
      .for("share");
    if (currencies.length !== new Set(ids).size) {
      throw new Error("Not found. Currency");
    }
    return currencies;
  }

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

  async total(walletId: string, currencyId: string) {
    await this.trackRead({
      and: [{ column: "walletId", method: "eq", value: walletId }],
    });
    await trackRepositoryRead(Wallet, this.db, {
      and: [{ column: "id", method: "eq", value: walletId }],
    });
    const [row] = await this.db
      .select({
        amount: sql<string>`trim_scale(coalesce(sum(${Table.amount}), 0))::text`,
      })
      .from(Table)
      .innerJoin(
        Wallet,
        and(activeRecord(Wallet), eq(Wallet.id, Table.walletId)),
      )
      .where(
        and(
          activeRecord(Table),
          eq(Table.walletId, walletId),
          eq(Table.currencyId, currencyId),
        ),
      );
    return row.amount;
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
      await this.db.insert(Table).values({
        walletId,
        currencyId,
        amount: delta,
      });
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

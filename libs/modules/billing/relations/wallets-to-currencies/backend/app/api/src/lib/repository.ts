import "reflect-metadata";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";

import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { currencyPrecision } from "@sps/shared-utils";
import Decimal from "decimal.js";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async lockWallets(ids: string[]) {
    const wallets = await this.db
      .select()
      .from(Wallet)
      .where(inArray(Wallet.id, ids))
      .orderBy(asc(Wallet.id))
      .for("update");
    if (wallets.length !== new Set(ids).size) {
      throw new Error("Not found. Wallet");
    }
    return wallets;
  }

  async lockCurrencies(ids: string[]) {
    const currencies = await this.db
      .select()
      .from(Currency)
      .where(inArray(Currency.id, ids))
      .orderBy(asc(Currency.id))
      .for("share");
    if (currencies.length !== new Set(ids).size) {
      throw new Error("Not found. Currency");
    }
    return currencies;
  }

  async checkWorkCurrency(
    walletIds: string[],
    currencyId: string,
    amounts: string[],
    acceptedPrecision?: number,
  ) {
    const [currency] = await this.lockCurrencies([currencyId]);
    const wallets = await this.lockWallets(walletIds);
    for (const wallet of wallets) {
      if (
        wallet.currencyMode &&
        !wallet.allowedCurrencyIds?.includes(currencyId)
      ) {
        throw new Error(
          "Validation error. Wallet does not support this currency",
        );
      }
    }
    const configured = wallets.some((wallet) => wallet.currencyMode);
    const digits = configured ? currencyPrecision(currency) : 12;
    if (acceptedPrecision !== undefined && acceptedPrecision !== digits) {
      throw new Error(
        "Conflict error. Work currency precision changed before reservation",
      );
    }
    if (amounts.some((amount) => new Decimal(amount).dp() > digits)) {
      throw new Error("Validation error. Amount exceeds currency precision");
    }
  }

  async checkBalancePrecision(
    walletId: string,
    currencyId: string,
    digits: number,
  ) {
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.walletId, walletId),
          eq(Table.currencyId, currencyId),
          sql`trunc(${Table.amount},${digits}::integer)<>${Table.amount}`,
        ),
      )
      .limit(1);
    if (row) {
      throw new Error(
        "Conflict error. Existing wallet balance exceeds currency precision",
      );
    }
  }

  async nonzeroCurrencies(walletId: string) {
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
    const [row] = await this.db
      .select({
        amount: sql<string>`trim_scale(coalesce(sum(${Table.amount}), 0))::text`,
      })
      .from(Table)
      .where(
        and(eq(Table.walletId, walletId), eq(Table.currencyId, currencyId)),
      );
    return row.amount;
  }

  // Caller holds the logical wallet/currency lock, including on first use.
  async applyDelta(walletId: string, currencyId: string, delta: string) {
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(eq(Table.walletId, walletId), eq(Table.currencyId, currencyId)),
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
      .where(eq(Table.id, row.id));
  }
}

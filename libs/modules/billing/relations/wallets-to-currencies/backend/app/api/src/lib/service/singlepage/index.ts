import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createService as createCurrencies } from "@sps/billing/models/currency/backend/app/api/src/lib/bootstrap";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import Decimal from "decimal.js";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  private async walletProjection(alias: string) {
    const { createService } =
      await import("@sps/billing/models/wallet/backend/app/api/src/lib/bootstrap");
    return createService(this.appAssembly).readProjection(alias);
  }

  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (Number(record.amount) !== 0) {
      throw new Error(
        "Conflict error. A wallet balance must be zero before removal",
      );
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  async lockAccounts(walletIds: string[], currencyIds: string[]) {
    const currency = createCurrencies(this.appAssembly).readProjection(
      "balance_currencies",
    );
    await currency.track({
      and: [{ column: "id", method: "inArray", value: currencyIds }],
    });
    const currencies = await this.readQueries
      .select()
      .from(currency.records)
      .where(inArray(currency.records.id, currencyIds))
      .orderBy(asc(currency.records.id))
      .for("share");
    if (currencies.length !== new Set(currencyIds).size) {
      throw new Error("Not found. Currency");
    }

    const wallets = await this.lockWallets(walletIds);
    return { wallets, currencies };
  }

  private async lockWallets(ids: string[]) {
    const wallet = await this.walletProjection("balance_wallets");
    await wallet.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const wallets = await this.readQueries
      .select()
      .from(wallet.records)
      .where(inArray(wallet.records.id, ids))
      .orderBy(asc(wallet.records.id))
      .for("update");
    if (wallets.length !== new Set(ids).size) {
      throw new Error("Not found. Wallet");
    }
    return wallets;
  }

  async checkPolicyBalances(
    walletId: string,
    currencies: Pick<Currency, "id" | "slug" | "minorUnitDigits">[],
  ) {
    const permitted = new Set(currencies.map(({ id }) => id));
    const funded = await this.repository.nonzeroCurrencies(walletId);
    if (funded.some(({ currencyId }) => !permitted.has(currencyId))) {
      throw new Error(
        "Conflict error. Wallet currency still has a balance or open obligation",
      );
    }
    for (const currency of currencies) {
      await this.checkBalancePrecision(
        currency.id,
        currencyPrecision(currency),
        walletId,
      );
    }
  }

  async checkBalancePrecision(
    currencyId: string,
    digits: number,
    walletId?: string,
  ) {
    if ((await this.repository.balanceDigits(currencyId, walletId)) > digits) {
      throw new Error(
        "Conflict error. Existing wallet balance exceeds currency precision",
      );
    }
  }

  async currencyIdsByWallet(walletIds: string[]) {
    const result = new Map<string, string[]>();
    const ids = [...new Set(walletIds.map((id) => id.toLowerCase()))];
    if (!ids.length) return result;
    const wallet = await this.walletProjection("linked_wallets");
    const balance = this.readProjection("linked_balances");
    const currency = createCurrencies(this.appAssembly).readProjection(
      "linked_currencies",
    );
    await wallet.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    await balance.track({
      and: [{ column: "walletId", method: "inArray", value: ids }],
    });
    await currency.track();
    const rows = await this.readQueries
      .select({
        walletId: balance.records.walletId,
        currencyId: balance.records.currencyId,
      })
      .from(balance.records)
      .innerJoin(
        wallet.records,
        eq(wallet.records.id, balance.records.walletId),
      )
      .innerJoin(
        currency.records,
        eq(currency.records.id, balance.records.currencyId),
      )
      .where(inArray(balance.records.walletId, ids))
      .orderBy(asc(balance.records.createdAt), asc(balance.records.id));
    // Historical deposits can have separate rows for the same currency.
    for (const { walletId, currencyId } of rows) {
      const currencies = result.get(walletId) ?? [];
      if (!currencies.includes(currencyId)) currencies.push(currencyId);
      result.set(walletId, currencies);
    }
    return result;
  }

  async hasCurrency(walletId: string, currencyId: string) {
    const connected = await this.currencyIdsByWallet([walletId]);
    return (
      connected
        .get(walletId.toLowerCase())
        ?.includes(currencyId.toLowerCase()) ?? false
    );
  }

  // The wallet service locks the account and checks balances and open holds first.
  async syncCurrencies(walletId: string, currencyIds: string[]) {
    const existing = await this.find({
      params: {
        filters: {
          and: [{ column: "walletId", method: "eq", value: walletId }],
        },
      },
    });
    const connected = new Set(existing.map((row) => row.currencyId));
    const requested = new Set(currencyIds);
    for (const currencyId of currencyIds) {
      if (!connected.has(currencyId)) {
        await this.create({ data: { walletId, currencyId, amount: "0" } });
      }
    }
    for (const row of existing) {
      if (!requested.has(row.currencyId)) await this.delete({ id: row.id });
    }
  }

  async checkWorkCurrency(
    walletIds: string[],
    currencyId: string,
    amounts: string[],
    acceptedPrecision?: number,
  ) {
    const {
      currencies: [currency],
    } = await this.lockAccounts(walletIds, [currencyId]);
    const digits = currencyPrecision(currency);
    if (acceptedPrecision !== undefined && acceptedPrecision !== digits) {
      throw new Error(
        "Conflict error. Work currency precision changed before reservation",
      );
    }
    if (amounts.some((amount) => new Decimal(amount).dp() > digits)) {
      throw new Error("Validation error. Amount exceeds currency precision");
    }
  }

  async total(walletId: string, currencyId: string) {
    const wallet = await this.walletProjection("balance_wallet");
    const balance = this.readProjection("wallet_balance");
    await balance.track({
      and: [{ column: "walletId", method: "eq", value: walletId }],
    });
    await wallet.track({
      and: [{ column: "id", method: "eq", value: walletId }],
    });
    const [row] = await this.readQueries
      .select({
        amount: sql<string>`trim_scale(coalesce(sum(${balance.records.amount}), 0))::text`,
      })
      .from(balance.records)
      .innerJoin(
        wallet.records,
        eq(wallet.records.id, balance.records.walletId),
      )
      .where(
        and(
          eq(balance.records.walletId, walletId),
          eq(balance.records.currencyId, currencyId),
        ),
      );
    return row.amount;
  }

  applyDelta(walletId: string, currencyId: string, delta: string) {
    return withConsistencyTransaction(this.repository.db, async () => {
      const {
        currencies: [currency],
      } = await this.lockAccounts([walletId], [currencyId]);
      if (new Decimal(delta).dp() > currencyPrecision(currency)) {
        throw new Error("Validation error. Amount exceeds currency precision");
      }
      return this.repository.applyDelta(walletId, currencyId, delta);
    });
  }
}

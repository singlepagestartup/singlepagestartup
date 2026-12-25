import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  ne,
  notExists,
  notInArray,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as WalletLinks } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as CurrencyLinks } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Archived entries still belong to the ledger. Use the caller's locked
  // transaction so the references and balance cannot change before removal.
  static async assertUnusedAccount(
    db: Repository["db"],
    endpoint: "currencyId" | "walletId",
    id: string,
  ) {
    const links = endpoint === "currencyId" ? CurrencyLinks : WalletLinks;
    const column =
      endpoint === "currencyId"
        ? CurrencyLinks.currencyId
        : WalletLinks.walletId;
    await trackRepositoryRead(
      links,
      db,
      { and: [{ column: endpoint, method: "eq", value: id }] },
      { endpoints: false },
    );
    await trackRepositoryRead(
      Balance,
      db,
      { and: [{ column: endpoint, method: "eq", value: id }] },
      { endpoints: false },
    );
    const [entry] = await db
      .select({ id: links.id })
      .from(links)
      .where(eq(column, id))
      .limit(1);
    const [funded] = await db
      .select({ id: Balance.id })
      .from(Balance)
      .where(and(eq(Balance[endpoint], id), ne(Balance.amount, "0")))
      .limit(1);
    if (entry || funded) {
      throw new Error(
        "Conflict error. Existing ledger entries or balances prevent removal",
      );
    }
  }

  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }

  atomic<T>(run: () => Promise<T>) {
    return withConsistencyTransaction(this.db, run);
  }

  async lockOperation(
    senderWalletId: string,
    operationType: string,
    key: string,
  ) {
    await this.db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["billing.wallet-operation", senderWalletId, operationType, key])},0))`,
    );
  }

  async walletOperationByKey(
    senderWalletId: string,
    operationType: NonNullable<typeof Table.$inferSelect.operationType>,
    operationKey: string,
  ) {
    await this.trackRead();
    await trackRepositoryRead(WalletLinks, this.db);
    const [record] = await this.db
      // An archived posting must still reserve its idempotency key.
      .select({ transaction: Table, active: activeRecord(WalletLinks) })
      .from(Table)
      .innerJoin(
        WalletLinks,
        and(
          eq(WalletLinks.transactionId, Table.id),
          eq(WalletLinks.variant, "sender"),
          eq(WalletLinks.walletId, senderWalletId),
        ),
      )
      .where(
        and(
          eq(Table.operationType, operationType),
          eq(Table.operationKey, operationKey),
        ),
      )
      .limit(1);
    if (record && !record.active) {
      throw new Error(
        "Conflict error. Wallet operation is no longer available",
      );
    }
    return record?.transaction;
  }

  async walletOperationRows(
    walletIds: string[],
    limit: number,
    before?: string,
  ) {
    await this.trackRead();
    await trackRepositoryRead(WalletLinks, this.db);
    await trackRepositoryRead(TransactionLinks, this.db);
    const walletScope = (transactionId: SQLWrapper) => {
      const direct = this.db
        .select({ id: WalletLinks.id })
        .from(WalletLinks)
        .where(
          and(
            activeRecord(WalletLinks),
            eq(WalletLinks.transactionId, transactionId),
            inArray(WalletLinks.variant, [
              "sender",
              "recipient",
              "advance-recipient",
            ]),
            inArray(WalletLinks.walletId, walletIds),
          ),
        );
      const movement = this.db
        .select({ id: TransactionLinks.id })
        .from(TransactionLinks)
        .innerJoin(
          WalletLinks,
          and(
            activeRecord(WalletLinks),
            eq(WalletLinks.transactionId, TransactionLinks.targetTransactionId),
          ),
        )
        .where(
          and(
            activeRecord(TransactionLinks),
            eq(TransactionLinks.sourceTransactionId, transactionId),
            inArray(TransactionLinks.variant, ["movement", "charge-movement"]),
            inArray(WalletLinks.variant, ["sender", "recipient", "payer"]),
            inArray(WalletLinks.walletId, walletIds),
          ),
        );
      return or(exists(direct), exists(movement));
    };
    const cursor = alias(Table, "wallet_operation_cursor");
    const earlier = before
      ? sql`(${Table.createdAt},${Table.id}) < (${this.db
          .select({ createdAt: cursor.createdAt, id: cursor.id })
          .from(cursor)
          .where(
            and(
              activeRecord(cursor),
              eq(cursor.id, before),
              notInArray(cursor.kind, ["movement", "charge"]),
              walletScope(cursor.id),
            ),
          )})`
      : undefined;
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          notInArray(Table.kind, ["movement", "charge"]),
          walletScope(Table.id),
          earlier,
        ),
      )
      .orderBy(desc(Table.createdAt), desc(Table.id))
      .limit(limit);
  }

  async heldRows(params: { walletId?: string; currencyId?: string }) {
    await this.trackRead({
      and: [{ column: "state", method: "eq", value: "held" }],
    });
    await trackRepositoryRead(WalletLinks, this.db);
    await trackRepositoryRead(CurrencyLinks, this.db);
    const { walletId, currencyId } = params;
    const walletLinks = this.db
      .select({ id: WalletLinks.id })
      .from(WalletLinks)
      .where(
        and(
          activeRecord(WalletLinks),
          eq(WalletLinks.transactionId, Table.id),
          inArray(WalletLinks.variant, [
            "sender",
            "recipient",
            "advance-recipient",
            "provider",
          ]),
          walletId ? eq(WalletLinks.walletId, walletId) : undefined,
        ),
      );
    const denominations = this.db
      .select({ id: CurrencyLinks.id })
      .from(CurrencyLinks)
      .where(
        and(
          activeRecord(CurrencyLinks),
          eq(CurrencyLinks.transactionId, Table.id),
          eq(CurrencyLinks.variant, "denomination"),
        ),
      );
    const matchesCurrency = currencyId
      ? this.db
          .select({ id: CurrencyLinks.id })
          .from(CurrencyLinks)
          .where(
            and(
              activeRecord(CurrencyLinks),
              eq(CurrencyLinks.transactionId, Table.id),
              eq(CurrencyLinks.variant, "denomination"),
              eq(CurrencyLinks.currencyId, currencyId),
            ),
          )
      : undefined;
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.state, "held"),
          walletId ? exists(walletLinks) : undefined,
          matchesCurrency
            ? or(exists(matchesCurrency), notExists(denominations))
            : undefined,
        ),
      );
  }
}

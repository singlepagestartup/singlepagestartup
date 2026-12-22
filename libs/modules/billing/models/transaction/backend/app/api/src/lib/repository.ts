import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  and,
  desc,
  eq,
  exists,
  getTableColumns,
  inArray,
  notExists,
  notInArray,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Table as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as WalletLinks } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as CurrencyLinks } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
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
      .select(getTableColumns(Table))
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
    return record;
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
          eq(WalletLinks.transactionId, TransactionLinks.targetTransactionId),
        )
        .where(
          and(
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
          eq(Table.state, "held"),
          walletId ? exists(walletLinks) : undefined,
          matchesCurrency
            ? or(exists(matchesCurrency), notExists(denominations))
            : undefined,
        ),
      );
  }
}

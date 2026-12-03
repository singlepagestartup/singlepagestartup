import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  Table,
  bankQuoteConfirmationVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Line } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as Reservations } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { trackRepositoryRead } from "@sps/shared-backend-api";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as LineTransactions } from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/backend/repository/database";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async acceptedBankQuotes(receiptIds: string[]) {
    if (!receiptIds.length) {
      return [];
    }
    await this.trackRead();
    await trackRepositoryRead(Order, this.db);
    const rows = await this.db
      .select({
        id: Order.id,
        receiptId: Table.transactionId,
        terms: Order.bankQuote,
        type: Order.type,
      })
      .from(Order)
      .innerJoin(Table, eq(Table.orderId, Order.id))
      .where(
        and(
          eq(Table.variant, bankQuoteConfirmationVariant),
          inArray(Table.transactionId, receiptIds),
          sql`${Order.status} <> 'duplicate'`,
          isNotNull(Order.bankQuote),
        ),
      );
    return rows.flatMap((row) =>
      row.receiptId && row.terms
        ? [
            {
              receiptId: row.receiptId,
              orderId: row.type === "history" ? row.id : null,
              terms: { ...row.terms, id: row.id },
            },
          ]
        : [],
    );
  }

  async allocationRecords(input: {
    orderId?: string;
    receiptIds?: string[];
    variants: string[];
  }) {
    if (!input.variants.length || input.receiptIds?.length === 0) return [];
    await Promise.all(
      [Table, Transaction, Reservations, LineTransactions, Line].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    const lineAllocations = this.db
      .select({
        orderId: Line.orderId,
        orderLineId: Line.id,
        transactionId: LineTransactions.billingModuleTransactionId,
      })
      .from(LineTransactions)
      .innerJoin(Line, eq(Line.id, LineTransactions.ordersToProductsId))
      .where(eq(LineTransactions.variant, "allocation"))
      .as("line_allocations");
    return this.db
      .select({
        id: Table.id,
        orderId: Table.orderId,
        variant: Table.variant,
        document: Transaction,
        parentId: Reservations.reservationTransactionId,
        orderLineId: lineAllocations.orderLineId,
      })
      .from(Table)
      .innerJoin(Transaction, eq(Transaction.id, Table.transactionId))
      .leftJoin(
        Reservations,
        and(
          eq(Reservations.variant, "allocation"),
          eq(Reservations.settlementTransactionId, Transaction.id),
        ),
      )
      .leftJoin(
        lineAllocations,
        and(
          eq(lineAllocations.orderId, Table.orderId),
          eq(lineAllocations.transactionId, Transaction.id),
        ),
      )
      .where(
        and(
          inArray(Table.variant, input.variants),
          input.orderId ? eq(Table.orderId, input.orderId) : undefined,
          input.receiptIds
            ? or(
                inArray(Transaction.id, input.receiptIds),
                inArray(
                  Reservations.reservationTransactionId,
                  input.receiptIds,
                ),
              )
            : undefined,
        ),
      );
  }

  async settlementSource(transactionId: string) {
    await trackRepositoryRead(Reservations, this.db);
    await trackRepositoryRead(Wallets, this.db);
    const [source] = await this.db
      .select({
        reservationId: Reservations.reservationTransactionId,
        providerWalletId: Wallets.walletId,
      })
      .from(Reservations)
      .leftJoin(
        Wallets,
        and(
          eq(Wallets.transactionId, Reservations.reservationTransactionId),
          eq(Wallets.variant, "provider"),
        ),
      )
      .where(
        and(
          eq(Reservations.variant, "settlement"),
          eq(Reservations.settlementTransactionId, transactionId),
        ),
      );
    return source;
  }
  async lineOrderId(id: string) {
    const [line] = await this.db
      .select({ orderId: Line.orderId })
      .from(Line)
      .where(eq(Line.id, id));
    return line?.orderId;
  }
  withReceipt<T>(id: string, run: () => Promise<T>): Promise<T> {
    const execute = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"ecommerce-allocation:" + id},0))`,
      );
      return run();
    };
    if (consistencyContext.getStore()?.database) {
      return execute();
    }
    return withConsistencyTransaction(this.db, execute);
  }
}

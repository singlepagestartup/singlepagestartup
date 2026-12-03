import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as Line } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as Reservations } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Wallets } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { trackRepositoryRead } from "@sps/shared-backend-api";
import { and, eq, sql } from "drizzle-orm";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async settlementSource(transactionId: string) {
    await trackRepositoryRead(Reservations, this.db);
    await trackRepositoryRead(Wallets, this.db);
    const [source] = await this.db
      .select({
        reservationId: Reservations.reservationTransactionId,
        providerWalletId: Wallets.providerWalletId,
      })
      .from(Reservations)
      .leftJoin(
        Wallets,
        eq(Wallets.transactionId, Reservations.reservationTransactionId),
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

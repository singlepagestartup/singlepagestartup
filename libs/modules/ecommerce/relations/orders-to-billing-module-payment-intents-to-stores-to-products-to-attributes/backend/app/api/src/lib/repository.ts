import { inArray } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async bindWalletCheckout(rows: (typeof Table.$inferInsert)[]) {
    if (rows.length) await this.db.insert(Table).values(rows);
  }

  async releaseWalletCheckout(ids: string[]) {
    if (ids.length)
      await this.db
        .delete(Table)
        .where(inArray(Table.orderPaymentAllocationId, ids));
  }
}

import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  bindWalletCheckout(rows: (typeof Table.$inferInsert)[]) {
    return (this.repository as Repository).bindWalletCheckout(rows);
  }

  releaseWalletCheckout(ids: string[]) {
    return (this.repository as Repository).releaseWalletCheckout(ids);
  }

  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }
}

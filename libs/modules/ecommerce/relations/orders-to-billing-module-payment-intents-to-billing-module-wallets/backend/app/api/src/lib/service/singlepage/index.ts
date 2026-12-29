import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async walletsByAllocation(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "deposit" },
            {
              column: "orderPaymentAllocationId",
              method: "inArray",
              value: ids,
            },
          ],
        },
      },
    });
    const wallets = new Map<string, string>();
    for (const link of links) {
      const current = wallets.get(link.orderPaymentAllocationId);
      if (current && current !== link.billingModuleWalletId) {
        throw new Error(
          "Conflict error. Payment line has multiple deposit wallets",
        );
      }
      wallets.set(link.orderPaymentAllocationId, link.billingModuleWalletId);
    }
    return wallets;
  }
}

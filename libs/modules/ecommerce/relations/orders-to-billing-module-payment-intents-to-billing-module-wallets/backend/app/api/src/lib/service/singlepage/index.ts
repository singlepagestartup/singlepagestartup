import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  async walletsByAllocation(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const links = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "orderPaymentAllocationId",
              method: "inArray",
              value: ids,
            },
          ],
        },
      },
    });
    return new Map(
      links.map((link) => [
        link.orderPaymentAllocationId,
        link.billingModuleWalletId,
      ]),
    );
  }
}

import type { recordOrderWorkExpenseSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { Seller } from "../../../../../../../startup/billing/accounts/access/seller";
import { Service as WalletLocks } from "../../../../../../../startup/billing/accounts/orders/wallet-locks";
import { WalletOrder } from "../../../../../../billing/accounts/orders/order";

export class Service extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof recordOrderWorkExpenseSchema>,
  ) {
    return new WalletLocks(this.subject).withLocks(
      { actorId, storeIds: [c.storeId], walletIds: [] },
      async () => {
        await new Seller(this.subject).check(actorId, c.storeId, c.orderId);
        const allocation = this.ecommerce.ordersToBillingModuleTransactions;
        const receipt =
          await this.subject.modules.billing.transaction.findByIdReceipt({
            id: c.transactionId,
          });
        if (!receipt) throw new Error("Permission error. Receipt unavailable");

        if (
          !(await this.workReceipts(c.storeId, c.orderId, receipt.id)).some(
            (row) => row.id === receipt.id,
          )
        )
          throw new Error(
            "Permission error. Work receipt unavailable for this Store and order",
          );

        const { transactionId, orderId, orderLineId, amount, currencyId } = c;
        const entry = {
          transactionId,
          orderId,
          orderLineId,
          amount,
          currencyId,
        };
        const row = await allocation.allocate({
          ...entry,
          purpose: "work-expense",
        });
        return { id: row.id };
      },
    );
  }
}

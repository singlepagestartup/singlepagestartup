import type { prepareWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import { walletProductRoleScope } from "../../../ecommerce/order/product-roles";
import type { z } from "zod";
import { Buyer } from "../../../../startup/billing/accounts/access/buyer";
import { Service as SettlementSource } from "../../../../startup/billing/accounts/orders/settlement-source";
import { WalletOrder } from "./order";

export abstract class PreparePayment extends WalletOrder {
  protected async prepare(
    actorId: string,
    c: z.infer<typeof prepareWalletPaymentSchema> & { storeId?: string },
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    const payerAssignmentId = await new SettlementSource(this.subject).check(
      actorId,
      c.walletId,
      c.storeId,
      c.currencyId,
    );
    const q = await this.settlement.prepare({
      payerAssignmentId,
      payerStoreId: c.storeId,
      customerId: actorId,
      payerWalletId: c.walletId,
      orderId: c.orderId,
      currencyId: c.currencyId,
      offerId: c.offerId,
      subscriptionSnapshot: () =>
        walletProductRoleScope(this.subject, c.orderId),
    });
    const subscription = await this.subscriptionTerms(c.orderId, q.interval);
    return {
      ...this.previewRow(q),
      paymentIntentId: q.id,
      orderId: q.orderId,
      storeId: q.storeId,
      currencyId: q.currencyId,
      amount: q.amount,
      storeTitle: q.storeTitle,
      expiresAt: q.expiresAt,
      ...subscription,
    };
  }
}

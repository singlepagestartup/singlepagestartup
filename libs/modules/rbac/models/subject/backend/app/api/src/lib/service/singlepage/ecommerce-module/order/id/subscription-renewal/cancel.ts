import type { cancelSubscriptionRenewalSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { Buyer } from "../../../../../startup/billing/accounts/access/buyer";
import { WalletOrder } from "../../../../billing/accounts/orders/order";

export class Service extends WalletOrder {
  async execute(
    actorId: string,
    c: z.infer<typeof cancelSubscriptionRenewalSchema>,
  ) {
    await new Buyer(this.subject).check(actorId, c.orderId);
    return this.subject.ecommerceModuleOrderCancelSubscriptionRenewal({
      subjectId: actorId,
      orderId: c.orderId,
    });
  }
}

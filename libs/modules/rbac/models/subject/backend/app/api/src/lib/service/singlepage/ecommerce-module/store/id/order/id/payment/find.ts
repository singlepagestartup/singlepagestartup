import type { storeOrderPaymentsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { PaymentHistory } from "../../../../../../billing/accounts/orders/payment-history";

export class Service extends PaymentHistory {
  async execute(actorId: string, c: z.infer<typeof storeOrderPaymentsSchema>) {
    return this.history(actorId, { orderId: c.orderId, storeId: c.storeId });
  }
}

import type { confirmStoreWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { ConfirmPayment } from "../../../../../../../../../billing/accounts/orders/confirm-payment";

export class Service extends ConfirmPayment {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletPaymentSchema>,
  ) {
    return this.confirm(actorId, { ...c, storeId: c.storeId });
  }
}

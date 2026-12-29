import type { prepareStoreWalletPaymentSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import { PreparePayment } from "../../../../../../../../../billing/accounts/orders/prepare-payment";

export class Service extends PreparePayment {
  async execute(
    actorId: string,
    c: z.infer<typeof prepareStoreWalletPaymentSchema>,
  ) {
    return this.prepare(actorId, { ...c, storeId: c.storeId });
  }
}

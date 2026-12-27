import type { z } from "zod";
import type { quoteStoreWalletPayoutSchema } from "@sps/rbac/models/subject/sdk/model";
import { Quote } from "../../../../../../../billing/accounts/orders/quote";

export class Service extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletPayoutSchema>,
  ) {
    return this.prepare(actorId, c, {
      operationType: "transfer",
      payoutStoreId: c.storeId,
    });
  }
}

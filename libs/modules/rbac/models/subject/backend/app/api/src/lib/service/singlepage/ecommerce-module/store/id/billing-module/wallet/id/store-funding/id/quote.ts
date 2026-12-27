import type { z } from "zod";
import type { quoteStoreWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import { Quote } from "../../../../../../../../billing/accounts/orders/quote";

export class Service extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletFundingSchema>,
  ) {
    return this.prepare(actorId, c, {
      operationType: "transfer",
      fundingStoreId: c.fundingStoreId,
    });
  }
}

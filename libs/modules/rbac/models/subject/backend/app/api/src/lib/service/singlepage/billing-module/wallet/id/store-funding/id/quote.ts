import type { z } from "zod";
import type { quoteWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import { Quote } from "../../../../../billing/accounts/orders/quote";

export class Service extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletFundingSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer", fundingStoreId: c.fundingStoreId },
    );
  }
}

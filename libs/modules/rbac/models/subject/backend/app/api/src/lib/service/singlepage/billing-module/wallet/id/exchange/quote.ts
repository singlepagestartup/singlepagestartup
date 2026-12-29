import type { z } from "zod";
import type { quoteWalletExchangeSchema } from "@sps/rbac/models/subject/sdk/model";
import { Quote } from "../../../../billing/accounts/orders/quote";

export class Service extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletExchangeSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "exchange" },
    );
  }
}

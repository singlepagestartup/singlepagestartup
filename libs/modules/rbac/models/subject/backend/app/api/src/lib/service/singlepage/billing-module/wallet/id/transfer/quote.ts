import type { z } from "zod";
import type { quoteWalletTransferSchema } from "@sps/rbac/models/subject/sdk/model";
import { Quote } from "../../../../billing/accounts/orders/quote";

export class Service extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletTransferSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer" },
    );
  }
}

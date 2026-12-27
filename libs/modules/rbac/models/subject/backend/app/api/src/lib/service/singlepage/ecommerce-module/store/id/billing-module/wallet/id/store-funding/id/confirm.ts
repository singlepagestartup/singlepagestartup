import type { z } from "zod";
import type { confirmStoreWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import { Confirm } from "../../../../../../../../billing/accounts/orders/confirm";

export class Service extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletFundingSchema>,
  ) {
    return this.post(actorId, c, {
      operationType: "transfer",
      fundingStoreId: c.fundingStoreId,
    });
  }
}

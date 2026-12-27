import type { z } from "zod";
import type { confirmWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import { Confirm } from "../../../../../billing/accounts/orders/confirm";

export class Service extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletFundingSchema>,
  ) {
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer", fundingStoreId: c.fundingStoreId },
    );
  }
}

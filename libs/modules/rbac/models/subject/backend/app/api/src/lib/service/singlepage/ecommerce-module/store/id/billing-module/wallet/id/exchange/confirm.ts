import type { z } from "zod";
import type { confirmStoreWalletExchangeSchema } from "@sps/rbac/models/subject/sdk/model";
import { Confirm } from "../../../../../../../billing/accounts/orders/confirm";

export class Service extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletExchangeSchema>,
  ) {
    return this.post(actorId, c, { operationType: "exchange" });
  }
}

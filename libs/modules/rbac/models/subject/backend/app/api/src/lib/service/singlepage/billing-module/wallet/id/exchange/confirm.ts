import type { z } from "zod";
import type { confirmWalletExchangeSchema } from "@sps/rbac/models/subject/sdk/model";
import { Confirm } from "../../../../billing/accounts/orders/confirm";

export class Service extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletExchangeSchema>,
  ) {
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "exchange" },
    );
  }
}

import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../../../billing/accounts/operation";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    input: z.output<typeof Input.updateStoreWalletTitleSchema>,
  ) {
    const { walletId, storeId, title } = input;
    return this.lock(actorId, [walletId], [storeId], async () => {
      await this.check(actorId, input);
      await this.subject.modules.billing.wallet.update({
        id: walletId,
        data: { title },
      });
      return { id: walletId };
    });
  }
}

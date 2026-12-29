import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "../../../../../billing/accounts/operation";

export class Service extends AccountOperation {
  execute(actorId: string, input: z.output<typeof Input.storeWalletSchema>) {
    return withConsistencySnapshot(async () => {
      await this.check(actorId, input);
      const [wallet] = await this.overview.storeWallets(
        actorId,
        input.storeId,
        input.walletId,
      );
      return wallet;
    });
  }
}

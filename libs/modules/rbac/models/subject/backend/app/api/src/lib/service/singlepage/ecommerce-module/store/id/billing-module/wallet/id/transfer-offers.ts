import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "../../../../../../billing/accounts/operation";

export class Service extends AccountOperation {
  execute(actorId: string, input: z.output<typeof Input.storeWalletSchema>) {
    return withConsistencySnapshot(async () => {
      await this.check(actorId, input);
      const offers = await this.bank.available({ walletId: input.walletId });
      return this.overview.offers(
        offers.filter((row) => row.baseCurrencyId === row.quoteCurrencyId),
      );
    });
  }
}

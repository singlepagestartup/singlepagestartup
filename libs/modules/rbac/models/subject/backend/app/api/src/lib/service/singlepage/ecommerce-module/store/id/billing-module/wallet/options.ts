import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "../../../../../billing/accounts/operation";
import { StoreOwner } from "../../../../../../startup/billing/accounts/access/store-owner";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    { storeId }: z.output<typeof Input.storeWalletOptionsSchema>,
  ) {
    return withConsistencySnapshot(async () => {
      await new StoreOwner(this.subject).check(actorId, storeId);
      const [currencies, servicingBanks] = await Promise.all([
        this.subject.modules.billing.currency.find(),
        this.overview.servicingBanks(),
      ]);
      return {
        currencies: currencies.map((row) => this.overview.currency(row)),
        servicingBanks,
      } satisfies Input.IStoreWalletOptions;
    });
  }
}

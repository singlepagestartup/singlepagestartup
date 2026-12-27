import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../billing/accounts/operation";
import { StoreOwner } from "../../../../../../startup/billing/accounts/access/store-owner";
import { WalletSource } from "../../../../../../startup/billing/accounts/access/wallet-source";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    input: z.output<typeof Input.assignStoreWalletSchema>,
  ) {
    const { walletId, storeId, sourceStoreId, role, currencyId } = input;
    const stores = sourceStoreId ? [storeId, sourceStoreId] : [storeId];
    return this.lock(actorId, [walletId], stores, async () => {
      await new StoreOwner(this.subject).check(actorId, storeId);
      await new WalletSource(this.subject).check(
        actorId,
        walletId,
        sourceStoreId,
      );
      const wallet = await this.subject.modules.billing.wallet.findById({
        id: walletId,
      });
      if (!currencyId || !wallet?.allowedCurrencyIds?.includes(currencyId)) {
        throw new Error("Validation error. Select a supported wallet currency");
      }
      const row = await this.assignments.assign({
        storeId,
        walletId,
        role,
        currencyId,
      });
      return { id: row.id };
    });
  }
}

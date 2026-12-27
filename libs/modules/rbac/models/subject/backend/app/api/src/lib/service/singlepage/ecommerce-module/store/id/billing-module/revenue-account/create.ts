import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../../billing/accounts/operation";
import { StoreOwner } from "../../../../../../startup/billing/accounts/access/store-owner";
import { StoreWallet as Assignment } from "../../../../../../startup/billing/accounts/access/store-wallet";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    command: z.output<typeof Input.createStoreRevenueAccountSchema>,
  ) {
    return this.lock(actorId, [], [command.storeId], async () => {
      const storeId = command.storeId.toLowerCase();
      const currencyId = command.currencyId.toLowerCase();
      const { billing, ecommerce } = this.subject.modules;
      const assignments = ecommerce.storesToBillingModuleWallets;
      const scope = { storeId, role: "revenue" as const, currencyId };
      return assignments.withAssignmentLocks(
        [scope],
        async () => {
          await new StoreOwner(this.subject).check(actorId, storeId);
          const current = await assignments.settlement(
            storeId,
            "revenue",
            currencyId,
          );
          if (current) {
            await new Assignment(this.subject).check(
              actorId,
              storeId,
              current.walletId,
              currencyId,
            );
            return { id: current.id };
          }

          const [store, currency] = await Promise.all([
            ecommerce.store.findById({ id: storeId }),
            billing.currency.findById({ id: currencyId }),
          ]);
          if (!store) {
            throw new Error("Not Found error. Store not found");
          }
          if (!currency || currency.slug.toUpperCase() === "TOKEN") {
            throw new Error("Validation error. Select a settlement currency");
          }

          const wallet = await billing.wallet.create({
            data: { variant: "default" },
          });
          await billing.wallet.updateCurrencyPolicy(wallet.id, "single", [
            currencyId,
          ]);
          const assignment = await assignments.assign({
            ...scope,
            walletId: wallet.id,
          });
          return { id: assignment.id };
        },
        true,
      );
    });
  }
}

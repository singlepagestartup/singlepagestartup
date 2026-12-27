import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "./operation";
import { StoreOwner } from "../../../startup/billing/accounts/access/store-owner";
import { StoreWallet as Assignment } from "../../../startup/billing/accounts/access/store-wallet";
import { WalletSource } from "../../../startup/billing/accounts/access/wallet-source";
export class StoreWallets extends AccountOperation {
  execute(
    actorId: string,
    { storeId }: z.output<typeof Input.storeWalletsSchema>,
  ) {
    return withConsistencySnapshot(() =>
      this.overview.storeWallets(actorId, storeId),
    );
  }
}

export class StoreWalletAssignments extends AccountOperation {
  execute(
    actorId: string,
    { storeId }: z.output<typeof Input.storeWalletAssignmentsSchema>,
  ) {
    return withConsistencySnapshot(async () => {
      await new StoreOwner(this.subject).check(actorId, storeId);
      return this.overview.storeAccounts(storeId);
    });
  }
}

export class CreateStoreRevenueAccount extends AccountOperation {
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

export class AssignStoreWallet extends AccountOperation {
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

export class EndStoreWalletAssignment extends AccountOperation {
  execute(
    actorId: string,
    {
      walletId,
      storeId,
      assignmentId,
    }: z.output<typeof Input.endStoreWalletAssignmentSchema>,
  ) {
    return this.lock(actorId, [walletId], [storeId], async () => {
      const current = await new Assignment(this.subject).check(
        actorId,
        storeId,
        walletId,
      );
      if (!current.some((row) => row.id === assignmentId)) {
        throw new Error("Permission error. Assignment unavailable");
      }
      await this.assignments.endAssignment({ id: assignmentId });
      return { id: assignmentId };
    });
  }
}

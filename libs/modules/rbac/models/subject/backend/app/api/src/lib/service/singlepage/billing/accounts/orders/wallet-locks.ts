import { type AccountServices } from "../../../../startup/billing/accounts/access";

interface IWalletScope {
  actorId: string;
  walletIds: string[];
  storeIds: string[];
  operationKey?: string;
}

export class Service {
  constructor(
    protected readonly subject: Pick<AccountServices, "module" | "modules"> & {
      repository: Pick<AccountServices["repository"], "withWalletLocks">;
    },
  ) {}
  withLocks<T>(
    { actorId, walletIds, storeIds, operationKey }: IWalletScope,
    operation: () => Promise<T>,
  ) {
    const keys = walletIds.map((id) => id.toLowerCase());
    if (operationKey) {
      keys.push("operation:" + actorId + ":" + operationKey);
    }
    // The owning services lock active rows before access is checked again.
    // FOR SHARE blocks updates and soft deletion through ordinary CRUD too.
    return this.subject.repository.withWalletLocks(
      keys,
      async () => {
        await this.subject.module.subjectsToEcommerceModuleStores.lockMemberships(
          actorId,
          storeIds,
        );
        await this.subject.modules.ecommerce.storesToBillingModuleWallets.lockWalletAssignments(
          walletIds,
        );
        return operation();
      },
      true,
    );
  }
}

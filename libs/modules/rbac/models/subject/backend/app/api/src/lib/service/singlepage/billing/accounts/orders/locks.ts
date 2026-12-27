import { WalletSource } from "../../../../startup/billing/accounts/access/wallet-source";
import { AvailableWallets } from "../../../../startup/billing/accounts/access/available-wallets";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { criteria } from "../../../ecommerce/customer-work/utils";

interface IWalletScope {
  actorId: string;
  walletIds: string[];
  storeIds: string[];
  operationKey?: string;
}

export class WalletLocks {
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

export class SettlementSource {
  constructor(
    protected readonly subject: Pick<
      AccountServices,
      "module" | "modules" | "findById"
    >,
  ) {}
  async check(
    actorId: string,
    walletId: string,
    storeId: string | undefined,
    currencyId: string,
  ) {
    const rows = await new WalletSource(this.subject).check(
      actorId,
      walletId,
      storeId,
      currencyId,
    );
    return rows?.map((row) => row.id).sort()[0];
  }
}

export class WalletOperationKey {
  constructor(protected readonly subject: AccountServices) {}
  async verifyOperationKey(
    actorId: string,
    walletId: string,
    operationType: "exchange" | "transfer" | "payout" | "checkout",
    operationKey: string,
  ) {
    const receipts = await this.subject.modules.billing.transaction.findReceipt(
      criteria({ operationType, operationKey }),
    );
    const others = receipts.filter(
      (row) =>
        row.walletPosting && row.walletPosting.senderWalletId !== walletId,
    );
    if (!others.length) {
      return;
    }
    const actors =
      await this.subject.module.subjectsToBillingModuleTransactions.initiators(
        others.map((row) => row.id),
      );
    const wallets = await new AvailableWallets(this.subject).read(actorId);
    const otherWallets = new Set(wallets.map((row) => row.walletId));
    if (
      others.some(
        (row) =>
          actors.get(row.id) === actorId ||
          (row.walletPosting &&
            otherWallets.has(row.walletPosting.senderWalletId)),
      )
    ) {
      throw new Error(
        "Conflict error. Operation key already used for another wallet",
      );
    }
  }
}

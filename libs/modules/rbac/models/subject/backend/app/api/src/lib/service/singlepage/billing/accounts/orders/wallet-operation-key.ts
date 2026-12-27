import { AvailableWallets } from "../../../../startup/billing/accounts/access/available-wallets";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { criteria } from "../../../ecommerce/customer-work/utils";

export class Service {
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

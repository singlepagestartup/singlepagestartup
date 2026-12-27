import type { z } from "zod";
import type {
  quoteWalletTransferSchema,
  confirmWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { Service as SettlementSource } from "../../../../startup/billing/accounts/orders/settlement-source";

export interface IWalletScope {
  walletId: string;
  storeId?: string;
  fundingStoreId?: string;
}
export type QuoteInput = z.infer<typeof quoteWalletTransferSchema> &
  IWalletScope;
export type ConfirmInput = z.infer<typeof confirmWalletTransferSchema> &
  IWalletScope;

export interface IQuoteScope {
  operationType: "exchange" | "transfer";
  payoutStoreId?: string;
  fundingStoreId?: string;
}

export abstract class WalletPosting {
  constructor(protected readonly subject: AccountServices) {}

  protected async checkRecipient(walletId: string, currencyId: string) {
    const links =
      await this.subject.modules.ecommerce.storesToBillingModuleWallets.current(
        { walletId, currencyId },
      );
    for (const link of links) {
      if (link.role === "servicing" || link.startsAt > new Date()) {
        continue;
      }
      const store = await this.subject.modules.ecommerce.store.findById({
        id: link.storeId,
      });
      if (store) {
        return;
      }
    }
    const owner =
      await this.subject.module.subjectsToBillingModuleWallets.forWallet(
        walletId,
      );
    if (owner && (await this.subject.findById({ id: owner.subjectId }))) {
      await new PersonalWallet(this.subject).check(owner.subjectId, walletId);
      return;
    }
    throw new Error("Permission error. Recipient account is unavailable");
  }

  protected async source(
    actorId: string,
    c: IWalletScope,
    currencyId: string,
    targetCurrencyId: string,
    scope: IQuoteScope,
  ) {
    const source = new SettlementSource(this.subject);
    const sourceAssignmentId = await source.check(
      actorId,
      c.walletId,
      c.storeId,
      currencyId,
    );
    let targetAssignmentId: string | undefined;
    if (scope.operationType === "exchange") {
      targetAssignmentId = await source.check(
        actorId,
        c.walletId,
        c.storeId,
        targetCurrencyId,
      );
    }
    return { sourceAssignmentId, sourceStoreId: c.storeId, targetAssignmentId };
  }
}

import type { z } from "zod";
import type {
  quoteWalletTransferSchema,
  confirmWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletRecipient } from "../../../../startup/billing/accounts/access/wallet-recipient";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { Service as SettlementSource } from "../../../../startup/billing/accounts/orders/settlement-source";

export interface IWalletScope {
  walletId: string;
  storeId?: string;
}
export type QuoteInput = z.infer<typeof quoteWalletTransferSchema> &
  IWalletScope;
export type ConfirmInput = z.infer<typeof confirmWalletTransferSchema> &
  IWalletScope;

export interface IQuoteScope {
  operationType: "exchange" | "transfer";
}

export abstract class WalletPosting {
  constructor(protected readonly subject: AccountServices) {}

  protected async checkRecipient(walletId: string, currencyId: string) {
    await new WalletRecipient(this.subject).check(walletId, currencyId);
  }

  protected async source(actorId: string, c: IWalletScope, currencyId: string) {
    const source = new SettlementSource(this.subject);
    const sourceAssignmentId = await source.check(
      actorId,
      c.walletId,
      c.storeId,
      currencyId,
    );
    return { sourceAssignmentId, sourceStoreId: c.storeId };
  }
}

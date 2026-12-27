import type { z } from "zod";
import type {
  IAccountQuote,
  quoteWalletTransferSchema,
  quoteWalletExchangeSchema,
  quoteWalletFundingSchema,
  quoteStoreWalletTransferSchema,
  quoteStoreWalletExchangeSchema,
  quoteStoreWalletFundingSchema,
  quoteStoreWalletPayoutSchema,
  confirmWalletTransferSchema,
  confirmWalletExchangeSchema,
  confirmWalletFundingSchema,
  confirmStoreWalletTransferSchema,
  confirmStoreWalletExchangeSchema,
  confirmStoreWalletFundingSchema,
  confirmStoreWalletPayoutSchema,
} from "@sps/rbac/models/subject/sdk/model";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import {
  WalletLocks,
  WalletOperationKey,
  SettlementSource,
} from "../../../../startup/billing/accounts/orders/locks";

interface IWalletScope {
  walletId: string;
  storeId?: string;
  fundingStoreId?: string;
}
type QuoteInput = z.infer<typeof quoteWalletTransferSchema> & IWalletScope;
type ConfirmInput = z.infer<typeof confirmWalletTransferSchema> & IWalletScope;

interface IQuoteScope {
  operationType: "exchange" | "transfer";
  payoutStoreId?: string;
  fundingStoreId?: string;
}

abstract class WalletPosting {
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
    if (scope.fundingStoreId) {
      await new StoreOwner(this.subject).check(actorId, scope.fundingStoreId);
    }
    return { sourceAssignmentId, sourceStoreId: c.storeId, targetAssignmentId };
  }
}

abstract class Quote extends WalletPosting {
  protected async prepare(actorId: string, c: QuoteInput, scope: IQuoteScope) {
    if ((c.purpose === "payout") !== Boolean(scope.payoutStoreId)) {
      throw new Error(
        "Validation error. Payout purpose requires the payout route",
      );
    }
    const source = await this.source(
      actorId,
      c,
      c.currencyId,
      c.targetCurrencyId,
      scope,
    );
    await this.checkRecipient(c.recipientWalletId, c.targetCurrencyId);
    const bank = this.subject.modules.ecommerce.storesToProducts.bank;
    const quote = await bank.quote(
      {
        ...scope,
        senderWalletId: c.walletId,
        recipientWalletId: c.recipientWalletId,
        currencyId: c.currencyId,
        targetCurrencyId: c.targetCurrencyId,
        quantity: c.quantity,
        mode: c.mode,
        purpose: c.purpose,
        offerId: c.offerId,
      },
      false,
      source,
    );
    return this.quoteView(quote);
  }
  private quoteView(q: IBankQuote): IAccountQuote {
    return {
      id: q.id,
      storeId: q.storeId,
      versionId: q.versionId,
      expiresAt: q.expiresAt,
      quantity: q.quantity,
      mode: q.mode,
      sourceAmount: q.sourceAmount,
      targetAmount: q.targetAmount,
      sourcePrecision: q.sourcePrecision,
      targetPrecision: q.targetPrecision,
      offerId: q.offerId,
      sku: q.sku,
      rate: q.rate,
      side: q.side,
      debit: { currencyId: q.currencyId, amount: q.debit },
      credit: { currencyId: q.targetCurrencyId, amount: q.credit },
      fees: q.charges.map((fee) => ({
        kind: fee.kind,
        value: fee.value,
        amount: fee.amount,
        currencyId: fee.currencyId,
        payer: fee.payer,
        formula: fee.formula,
        quantity: fee.quantity,
        refundable: fee.refundable,
        recipientStoreId: fee.recipientStoreId ?? q.storeId,
        offerId: fee.offerId ?? q.offerId,
        recipientWalletId: fee.recipientWalletId,
      })),
    };
  }
}

abstract class Confirm extends WalletPosting {
  protected async post(actorId: string, c: ConfirmInput, scope: IQuoteScope) {
    const bank = this.subject.modules.ecommerce.storesToProducts.bank;
    const storeIds = [c.storeId, scope.fundingStoreId].filter(
      (id): id is string => Boolean(id),
    );
    return new WalletLocks(this.subject).withLocks(
      {
        actorId,
        walletIds: [c.walletId],
        storeIds,
        operationKey: c.operationKey,
      },
      async () => {
        const result = await bank.confirm(
          {
            senderWalletId: c.walletId,
            quoteId: c.quoteId,
            operationKey: c.operationKey,
          },
          {
            authorize: async (q) => {
              if (
                q.operationType !== scope.operationType ||
                q.senderWalletId !== c.walletId ||
                q.payoutStoreId !== scope.payoutStoreId ||
                q.fundingStoreId !== scope.fundingStoreId ||
                (q.purpose === "payout") !== Boolean(scope.payoutStoreId)
              ) {
                throw new Error(
                  "Permission error. The quote belongs to another operation",
                );
              }
              const source = await this.source(
                actorId,
                c,
                q.currencyId,
                q.targetCurrencyId,
                scope,
              );
              if (
                source.sourceAssignmentId !== q.sourceAssignmentId ||
                source.sourceStoreId !== q.sourceStoreId ||
                source.targetAssignmentId !== q.targetAssignmentId
              ) {
                throw new Error(
                  "Permission error. The source assignment changed",
                );
              }
              if (scope.payoutStoreId) {
                const accounts = await new StoreWallet(this.subject).read(
                  scope.payoutStoreId,
                  c.walletId,
                  q.currencyId,
                );
                if (
                  !accounts.some(
                    (row) =>
                      row.id === q.payoutAssignmentId &&
                      (row.role === "revenue" ||
                        row.role === "bank-settlement"),
                  )
                ) {
                  throw new Error(
                    "Permission error. The payout assignment changed",
                  );
                }
              }
              await new WalletOperationKey(this.subject).verifyOperationKey(
                actorId,
                c.walletId,
                scope.payoutStoreId ? "payout" : q.operationType,
                c.operationKey,
              );
            },
            beforePosting: async (q) => {
              await this.subject.modules.ecommerce.storesToBillingModuleWallets.lockWalletAssignments(
                [q.recipientWalletId],
              );
              await this.checkRecipient(
                q.recipientWalletId,
                q.targetCurrencyId,
              );
            },
            onPosted: async (transactionId) => {
              await this.subject.module.subjectsToBillingModuleTransactions.recordInitiator(
                actorId,
                transactionId,
              );
            },
            onExchangeOrder: async (orderId) => {
              await this.subject.module.subjectsToEcommerceModuleOrders.create({
                data: { subjectId: actorId, ecommerceModuleOrderId: orderId },
              });
            },
          },
        );
        return {
          receiptId: result.receipt.id,
          orderId: result.orderId ?? undefined,
        };
      },
    );
  }
}
export class QuoteWalletTransfer extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletTransferSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer" },
    );
  }
}
export class QuoteWalletExchange extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletExchangeSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "exchange" },
    );
  }
}
export class QuoteWalletFunding extends Quote {
  async execute(actorId: string, c: z.infer<typeof quoteWalletFundingSchema>) {
    return this.prepare(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer", fundingStoreId: c.fundingStoreId },
    );
  }
}
export class QuoteStoreWalletTransfer extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletTransferSchema>,
  ) {
    return this.prepare(actorId, c, { operationType: "transfer" });
  }
}
export class QuoteStoreWalletExchange extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletExchangeSchema>,
  ) {
    return this.prepare(actorId, c, { operationType: "exchange" });
  }
}
export class QuoteStoreWalletFunding extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletFundingSchema>,
  ) {
    return this.prepare(actorId, c, {
      operationType: "transfer",
      fundingStoreId: c.fundingStoreId,
    });
  }
}
export class QuoteStoreWalletPayout extends Quote {
  async execute(
    actorId: string,
    c: z.infer<typeof quoteStoreWalletPayoutSchema>,
  ) {
    return this.prepare(actorId, c, {
      operationType: "transfer",
      payoutStoreId: c.storeId,
    });
  }
}
export class ConfirmWalletTransfer extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletTransferSchema>,
  ) {
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer" },
    );
  }
}
export class ConfirmWalletExchange extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletExchangeSchema>,
  ) {
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "exchange" },
    );
  }
}
export class ConfirmWalletFunding extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletFundingSchema>,
  ) {
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer", fundingStoreId: c.fundingStoreId },
    );
  }
}
export class ConfirmStoreWalletTransfer extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletTransferSchema>,
  ) {
    return this.post(actorId, c, { operationType: "transfer" });
  }
}
export class ConfirmStoreWalletExchange extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletExchangeSchema>,
  ) {
    return this.post(actorId, c, { operationType: "exchange" });
  }
}
export class ConfirmStoreWalletFunding extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletFundingSchema>,
  ) {
    return this.post(actorId, c, {
      operationType: "transfer",
      fundingStoreId: c.fundingStoreId,
    });
  }
}
export class ConfirmStoreWalletPayout extends Confirm {
  async execute(
    actorId: string,
    c: z.infer<typeof confirmStoreWalletPayoutSchema>,
  ) {
    return this.post(actorId, c, {
      operationType: "transfer",
      payoutStoreId: c.storeId,
    });
  }
}

import type { IAccountQuote } from "@sps/rbac/models/subject/sdk/model";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { WalletPosting, type IQuoteScope, type QuoteInput } from "./bank";

export abstract class Quote extends WalletPosting {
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

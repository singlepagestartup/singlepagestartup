import { WorkPayment } from "../../../../startup/billing/work-payment";
import { criteria } from "../../../ecommerce/customer-work/utils";
import { Buyer } from "../../../../startup/billing/accounts/access/buyer";
import { Seller } from "../../../../startup/billing/accounts/access/seller";
import { WalletOrder } from "./order";

export abstract class PaymentHistory extends WalletOrder {
  protected async history(
    actorId: string,
    c: { orderId: string; storeId?: string },
  ) {
    let soleSeller = false;
    if (c.storeId) {
      await new Seller(this.subject).check(actorId, c.storeId, c.orderId);
      const links = await this.ecommerce.storesToOrders.find(
        criteria({ orderId: c.orderId }),
      );
      soleSeller =
        links.length > 0 && links.every((link) => link.storeId === c.storeId);
    } else {
      await new Buyer(this.subject).check(actorId, c.orderId);
    }
    const history = await this.settlement.history({
      orderId: c.orderId,
      includeExpenses: Boolean(c.storeId),
      sellerStoreId: c.storeId,
      soleSeller,
      permittedWorkReceiptIds: c.storeId
        ? (await this.workReceipts(c.storeId, c.orderId)).map((row) => row.id)
        : [],
    });
    const initiators =
      await this.subject.module.subjectsToBillingModuleTransactions.initiators(
        history.items.flatMap((row) =>
          row.transactionId ? [row.transactionId] : [],
        ),
      );
    const rows = history.items.map((row) => ({
      initiatorId: row.transactionId
        ? initiators.get(row.transactionId)
        : undefined,
      id: row.id,
      receiptId: row.transactionId ?? row.invoiceId ?? row.id,
      purpose: row.purpose,
      source: row.source,
      invoiceId: row.invoiceId,
      transactionId: row.transactionId,
      provider: row.provider,
      providerPaymentId: row.providerPaymentId,
      providerPayments: row.providerPayments,
      providerChargeId: row.providerChargeId,
      providerBalanceTransactionId: row.providerBalanceTransactionId,
      amount: row.amount,
      currencyId: row.currencyId,
      originalReceiptId: row.originalReceiptId,
      exchangeTerms: row.exchangeTerms,
      feePayer: row.feePayer,
      feeRecipientStoreId: row.feeRecipientStoreId,
      refundedAmount: row.refundedAmount,
    }));
    if (c.storeId) {
      const earlier = await new WorkPayment(this.subject).legacyExpenses(
        c.storeId,
        c.orderId,
      );
      return [...rows, ...earlier];
    }
    return rows;
  }
}

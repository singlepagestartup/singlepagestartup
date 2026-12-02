import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type { IWalletPosting } from "@sps/billing/models/transaction/sdk/model";
import type {
  IOrderExchangeTerms,
  IWalletPurchaseQuote,
} from "@sps/ecommerce/models/order/sdk/model";
import { BankPricing } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/pricing";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { Service as Order } from "./index";

const Money = Decimal.clone({ precision: 100 });
const orderFilter = (orderId: string) => ({
  params: {
    filters: {
      and: [{ column: "orderId", method: "eq" as const, value: orderId }],
    },
  },
});
interface IPrepare {
  customerId: string;
  payerWalletId: string;
  orderId: string;
  currencyId: string;
  offerId?: string;
}
interface IPay extends IPrepare {
  quoteId: string;
  operationKey: string;
}
interface IRefund {
  storeId: string;
  orderId: string;
  transactionId: string;
  amount: string;
  operationKey: string;
}
interface IMovement {
  exchangeTerms?: IOrderExchangeTerms;
  feePayer?: "sender" | "recipient";
  feeRecipientStoreId?: string;
  originalReceiptId?: string;
  refundableAmount?: string;
  refundedAmount?: string;
  remainingRefundable?: string;
  id: string;
  transactionId: string | null;
  orderId: string;
  orderLineId: string | null;
  purpose: string;
  currencyId: string;
  amount: string;
  source: "wallet" | "external";
  invoiceId?: string;
  paymentIntentId?: string;
  feeIndex?: number | null;
  originalAllocationId?: string | null;
}
export class WalletSettlement {
  constructor(private readonly order: Order) {}
  private get assignments() {
    return this.order.module.storesToBillingModuleWallets;
  }
  private get ledger() {
    return this.order.modules.billing.transaction;
  }
  private get allocations() {
    return this.order.module.ordersToBillingModuleTransactions;
  }
  async paidCheckouts(orderIds: string[]) {
    const rows = await this.order.repository.paidWalletCheckouts({ orderIds });
    return rows.map(({ terms }) => ({ terms }));
  }

  async acceptedForReceipts(receiptIds: string[]) {
    const rows = await this.order.repository.paidWalletCheckouts({
      receiptIds,
    });
    return new Map(rows.map(({ receiptId, terms }) => [receiptId, terms]));
  }

  async hasPostedPurchase(
    orderId: string,
    ownsWallet: (walletId: string) => Promise<boolean>,
  ) {
    const [payment] = await this.order.repository.paidWalletCheckouts({
      orderIds: [orderId],
    });
    if (!payment || !(await ownsWallet(payment.terms.payerWalletId)))
      return false;
    const receipt = await this.ledger.findById({ id: payment.receiptId });
    return receipt?.state === "posted" && receipt.operationType === "checkout";
  }
  async savedPayment(orderId: string) {
    const rows = await this.allocations.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "eq", value: orderId },
            {
              column: "purpose",
              method: "inArray",
              value: ["purchase", "exchange-debit"],
            },
          ],
        },
      },
    });
    const row = rows[0];
    if (row) {
      const receipt = await this.ledger.findById({ id: row.transactionId });
      if (!receipt) {
        throw new Error("Conflict error. Payment allocation has no receipt");
      }
      const currencyId = this.allocations.receiptCurrencyId(receipt, row);
      if (row.purpose === "purchase") {
        const total = (await this.acceptedForReceipts([receipt.id])).get(
          receipt.id,
        )?.amount;
        if (typeof total === "string") {
          return { amount: total, currencyId };
        }
      }
      return { amount: row.amount, currencyId };
    }
    return undefined;
  }
  private async purchase(
    orderId: string,
    currencyId: string,
    payerId?: string,
  ) {
    const lines = await this.order.module.ordersToProducts.find(
      orderFilter(orderId),
    );
    const work = await this.order.repository.fulfillmentForOrder(orderId);
    const customerId = payerId ?? work?.customerId;
    const accepted =
      customerId &&
      (await this.order.work.acceptedCheckout({ orderId, customerId, lines }));
    if (accepted && accepted.checkout.currencyId !== currencyId) {
      throw new Error(
        "Conflict error. The accepted work uses a different currency",
      );
    }
    if (accepted && accepted.purchaseQuote) {
      return {
        storeId: accepted.checkout.storeId,
        amount: accepted.checkout.price,
        offerVersion: accepted.purchaseQuote.version,
        lines: accepted.purchaseQuote.charges,
        work: accepted.checkout,
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      };
    }
    const selection = this.order.module.ordersToProducts.offerSelection(
      lines,
      currencyId,
    );
    const offer = await this.order.module.storesToProducts.findById({
      id: selection.offerId,
    });
    if (!offer) {
      throw new Error("Not Found error. The order offer is unavailable");
    }
    if (offer.settings?.walletDeposit) {
      throw new Error(
        "Validation error. Wallet deposits require an external payment",
      );
    }
    const quote = await this.order.module.storesToProducts.quote(
      selection,
      await this.order.fulfillmentQuoteOptions({ id: orderId }),
    );
    if (!quote.amount || quote.issues.length || quote.workMetered) {
      throw new Error(
        "Conflict error. " +
          (quote.issues[0]?.message ?? "No payable order quote"),
      );
    }
    const product = await this.order.module.product.findById({
      id: quote.productId,
    });
    if (product?.type !== "one_off") {
      throw new Error(
        "Conflict error. An external subscription mandate is required for recurring checkout",
      );
    }
    const amount = accepted ? accepted.checkout.price : quote.amount;
    let snapshot = accepted ? accepted.checkout : null;
    if (!snapshot && customerId) {
      snapshot = await this.order.work.walletCheckout({
        orderId,
        customerId,
        price: amount,
        currencyId,
      });
    }
    return {
      storeId: snapshot?.storeId ?? offer.storeId,
      amount,
      offerVersion: quote.version,
      lines: quote.charges,
      work: snapshot,
      expiresAt: quote.expiresAt,
    };
  }
  async options({
    orderId,
    currencyId,
  }: {
    orderId: string;
    currencyId: string;
  }) {
    if (!(await this.payable(orderId))) {
      return null;
    }
    const lines = await this.order.module.ordersToProducts.find(
      orderFilter(orderId),
    );
    const main = lines.find((line) => !line.parentLineId);
    if (!main?.offerId) {
      return null;
    }
    const work = await this.order.repository.fulfillmentForOrder(orderId);
    if (!work?.acceptedFileId) {
      const [product, offer] = await Promise.all([
        this.order.module.product.findById({ id: main.productId }),
        this.order.module.storesToProducts.findById({ id: main.offerId }),
      ]);
      if (
        product?.type !== "one_off" ||
        !offer ||
        offer.settings?.walletDeposit ||
        !(await this.assignments.settlement(
          work?.storeId ?? offer.storeId,
          "revenue",
          currencyId,
        ))
      ) {
        return null;
      }
    }
    const { amount, storeId } = await this.purchase(orderId, currencyId);
    const [store, settlement] = await Promise.all([
      this.order.module
        .storeService()
        .then((stores) => stores.findById({ id: storeId })),
      this.assignments.settlement(storeId, "revenue", currencyId),
    ]);
    if (!settlement) return null;
    const recipient = await this.order.modules.billing.wallet.findById({
      id: settlement.walletId,
    });
    if (!recipient?.allowedCurrencyIds?.includes(currencyId)) return null;
    const storeTitle =
      store?.title?.en ?? store?.title?.ru ?? store?.adminTitle ?? storeId;
    return {
      storeId,
      storeTitle,
      currencyId,
      amount,
      settlementWalletId: settlement.walletId,
    };
  }
  private async servicing(senderId: string, recipientId: string) {
    const assignments = await this.assignments.current({
      walletIds: [senderId, recipientId],
      role: "servicing",
    });
    const sender = assignments.find((row) => row.walletId === senderId);
    const recipient = assignments.find((row) => row.walletId === recipientId);
    if (!sender || !recipient || sender.storeId !== recipient.storeId) {
      return undefined;
    }
    return {
      storeId: sender.storeId,
      senderAssignmentId: sender.id,
      recipientAssignmentId: recipient.id,
    };
  }
  private async purchaseBankQuote(
    input: IPrepare,
    recipientWalletId: string,
    amount: string,
    lines: IOfferCharge[],
  ) {
    const quote = (quantity: string) =>
      this.order.module.storesToProducts.bank.quote(
        {
          offerId: input.offerId,
          senderWalletId: input.payerWalletId,
          recipientWalletId,
          currencyId: input.currencyId,
          targetCurrencyId: input.currencyId,
          quantity,
          mode: "debit",
          operationType: "transfer",
          purpose: "purchase",
        },
        true,
      );
    let bank = await quote(amount);
    const embedded = lines.filter(
      (line) =>
        line.role !== "product" &&
        bank.charges.some((fee) => fee.offerId === line.offerId),
    );
    let merchandise = new Money(amount);
    for (const line of embedded) {
      const charges = bank.charges.filter(
        (fee) => fee.offerId === line.offerId,
      );
      if (!line.lineId || charges.length !== 1) {
        throw new Error(
          "Conflict error. A commercial fee must identify one order line and one bank charge",
        );
      }
      if (charges[0].payer === "sender") {
        merchandise = merchandise.minus(line.amount);
      }
    }
    if (!merchandise.eq(amount)) {
      const revised = await quote(merchandise.toFixed());
      if (revised.versionId !== bank.versionId) {
        throw new Error(
          "Conflict error. The bank changed its fee during checkout preview",
        );
      }
      bank = revised;
    }
    for (const line of embedded) {
      const charge = bank.charges.find((fee) => fee.offerId === line.offerId);
      if (
        !charge ||
        charge.orderLineId ||
        !new Money(charge.amount).eq(line.amount) ||
        charge.currencyId !== input.currencyId ||
        charge.recipientStoreId !== line.providerStoreId
      ) {
        throw new Error(
          "Conflict error. The order fee differs from the accepted bank charge",
        );
      }
      charge.orderLineId = line.lineId;
    }
    return bank;
  }
  async preview(input: IPrepare) {
    await this.assertUnpaid(input.orderId);
    const purchase = await this.purchase(
      input.orderId,
      input.currencyId,
      input.customerId,
    );
    const assignment = await this.assignments.settlement(
      purchase.storeId,
      "revenue",
      input.currencyId,
    );
    if (!assignment || assignment.walletId === input.payerWalletId) {
      throw new Error(
        "Conflict error. Select a different payer wallet and a configured Store revenue wallet",
      );
    }
    const [payer, recipient, store, currency] = await Promise.all([
      this.order.modules.billing.wallet.findById({ id: input.payerWalletId }),
      this.order.modules.billing.wallet.findById({ id: assignment.walletId }),
      this.order.module
        .storeService()
        .then((stores) => stores.findById({ id: purchase.storeId })),
      this.order.modules.billing.currency.findById({ id: input.currencyId }),
    ]);
    if (
      !currency ||
      !payer?.allowedCurrencyIds?.includes(currency.id) ||
      !recipient?.allowedCurrencyIds?.includes(currency.id)
    ) {
      throw new Error(
        "Validation error. Both wallets must accept the order currency",
      );
    }
    const amount = BankPricing.amount(
      purchase.amount,
      currencyPrecision(currency),
    ).toFixed();
    const servicing = await this.servicing(
      input.payerWalletId,
      assignment.walletId,
    );
    if (!servicing) {
      throw new Error(
        "Conflict error. Both selected wallets must have active service at the same bank",
      );
    }
    const bank = input.offerId
      ? await this.purchaseBankQuote(
          input,
          assignment.walletId,
          amount,
          purchase.lines,
        )
      : undefined;
    const expiresAt =
      bank && Date.parse(bank.expiresAt) < Date.parse(purchase.expiresAt)
        ? bank.expiresAt
        : purchase.expiresAt;
    const quote: IWalletPurchaseQuote = {
      payerWalletId: input.payerWalletId,
      orderId: input.orderId,
      currencyId: input.currencyId,
      ...purchase,
      amount,
      id: randomUUID(),
      storeTitle:
        store?.title?.en ??
        store?.title?.ru ??
        store?.adminTitle ??
        purchase.storeId,
      recipientWalletId: assignment.walletId,
      assignmentId: assignment.id,
      charges: bank?.charges ?? [],
      debit: bank?.debit ?? amount,
      credit: bank?.credit ?? amount,
      expiresAt,
      servicing,
      bank,
    };
    return quote;
  }
  async prepare(input: IPrepare) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const quote = await this.preview(input);
      await this.order.repository.insertWalletCheckout(quote);
      return quote;
    });
  }
  private async payable(orderId: string) {
    const [order, attempts, allocations] = await Promise.all([
      this.order.findById({ id: orderId }),
      this.order.ordersToBillingModulePaymentIntents.find(orderFilter(orderId)),
      this.allocations.find(orderFilter(orderId)),
    ]);
    const work = order?.fulfillmentWork;
    const accepted =
      order?.type === "history" &&
      order.status === "delivering" &&
      work?.kind === "individual-service" &&
      work.state === "awaiting-payment" &&
      Boolean(work.acceptedFileId) &&
      !work.paid;
    const newCart = order?.type === "cart" && order.status === "new";
    return (
      (newCart || accepted) &&
      !attempts.length &&
      !allocations.some((a) => a.purpose === "purchase")
    );
  }
  private async assertUnpaid(orderId: string) {
    if (!(await this.payable(orderId))) {
      throw new Error(
        "Conflict error. The order already has a payment attempt or is no longer payable",
      );
    }
  }
  async pay(
    input: IPay,
    callbacks: {
      authorize?: (quote: IWalletPurchaseQuote) => Promise<void>;
      onPaid?: (orderId: string) => Promise<void>;
    } = {},
  ) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const saved = await this.order.repository.walletCheckout(
        input.quoteId,
        input.orderId,
        input.payerWalletId,
      );
      if (
        !saved ||
        saved.terms.payerWalletId !== input.payerWalletId ||
        saved.terms.currencyId !== input.currencyId
      ) {
        throw new Error(
          "Conflict error. Wallet checkout terms differ from the accepted quote",
        );
      }
      const q = saved.terms;
      await callbacks.authorize?.(q);
      const previous = await this.ledger.walletOperationByKey(
        input.payerWalletId,
        "checkout",
        input.operationKey,
      );
      if (previous) {
        if (previous.id !== saved.receiptId) {
          throw new Error(
            "Conflict error. Checkout key identifies another payment",
          );
        }
        return previous;
      }
      await this.assertUnpaid(q.orderId);
      const scopes = [
        this.assignments.scope({
          role: "revenue",
          storeId: q.storeId,
          walletId: q.recipientWalletId,
          currencyId: q.currencyId,
        }),
      ];
      if (!q.bank) {
        scopes.push(
          { role: "servicing", walletId: q.payerWalletId },
          { role: "servicing", walletId: q.recipientWalletId },
        );
      }
      return this.assignments.withAssignmentLocks(scopes, async () => {
        const recipient = await this.assignments.settlement(
          q.storeId,
          "revenue",
          q.currencyId,
        );
        if (
          recipient?.id !== q.assignmentId ||
          recipient.walletId !== q.recipientWalletId ||
          Date.parse(q.expiresAt) <= Date.now()
        ) {
          throw new Error(
            "Conflict error. Checkout expired or the revenue wallet changed",
          );
        }
        if (!q.bank) {
          const servicing = await this.servicing(
            q.payerWalletId,
            q.recipientWalletId,
          );
          if (
            !q.servicing ||
            !servicing ||
            servicing.storeId !== q.servicing.storeId ||
            servicing.senderAssignmentId !== q.servicing.senderAssignmentId ||
            servicing.recipientAssignmentId !==
              q.servicing.recipientAssignmentId
          ) {
            throw new Error(
              "Conflict error. The checkout bank assignment changed. Request a new quote",
            );
          }
        }
        const reservations = this.order.ordersToBillingModulePaymentIntents;
        await reservations.lockOffers({
          offerIds: q.lines.map((line) => line.offerId),
        });
        const current = await this.purchase(
          q.orderId,
          q.currencyId,
          input.customerId,
        );
        if (
          current.offerVersion !== q.offerVersion ||
          current.storeId !== q.storeId ||
          current.lines.length !== q.lines.length ||
          !current.lines.every((line) =>
            q.lines.some(
              (savedLine) =>
                savedLine.offerId === line.offerId &&
                savedLine.lineId === line.lineId &&
                savedLine.productId === line.productId &&
                savedLine.quantity === line.quantity,
            ),
          ) ||
          !new Money(current.amount).eq(q.amount) ||
          (current.work?.fileId ?? null) !== (q.work?.fileId ?? null)
        ) {
          throw new Error(
            "Conflict error. Cart or accepted work changed after checkout preview",
          );
        }
        const post = async (posting: IWalletPosting) => {
          const receipt = await this.ledger.postWalletOperation({
            ...posting,
            operationType: "checkout",
          });
          await this.order.repository.acceptWalletCheckout(q.id, receipt.id);
          await this.allocations.allocate({
            orderId: q.orderId,
            transactionId: receipt.id,
            currencyId: q.currencyId,
            amount: posting.amount,
            purpose: "purchase",
            allocationKey: "purchase",
          });
          for (const [feeIndex, charge] of q.charges.entries()) {
            await this.allocations.allocate({
              orderId: q.orderId,
              transactionId: receipt.id,
              currencyId: charge.currencyId,
              amount: charge.amount,
              purpose: "service-fee",
              feeIndex,
              orderLineId: charge.orderLineId,
              allocationKey: charge.id,
            });
          }
          await reservations.consumeWalletPurchase(current.lines);
          const currencies = this.order.module.ordersToBillingModuleCurrencies;
          const existing = await currencies.find(orderFilter(q.orderId));
          const link = existing.find(
            (l) => l.billingModuleCurrencyId === q.currencyId,
          );
          if (link) {
            await currencies.update({
              id: link.id,
              data: { amount: q.amount },
            });
          } else {
            await currencies.create({
              data: {
                orderId: q.orderId,
                billingModuleCurrencyId: q.currencyId,
                amount: q.amount,
              },
            });
          }
          if (q.work) {
            await this.order.repository.patchFulfillment(q.orderId, {
              paid: {
                ...q.work,
                id: randomUUID(),
                paidAt: new Date().toISOString(),
                transactionId: receipt.id,
              },
              state: "paid",
            });
          }
          await this.order.update({
            id: q.orderId,
            data: { type: "history", status: "paid" },
          });
          await callbacks.onPaid?.(q.orderId);
          return receipt;
        };
        if (q.bank) {
          return this.order.module.storesToProducts.bank.lockedPosting(
            q.bank,
            input.operationKey,
            post,
          );
        }
        return post({
          operationKey: input.operationKey,
          operationType: "checkout",
          purpose: "purchase",
          senderWalletId: q.payerWalletId,
          recipientWalletId: q.recipientWalletId,
          currencyId: q.currencyId,
          amount: q.amount,
          charges: [],
          movements: [
            {
              fromWalletId: q.payerWalletId,
              toWalletId: q.recipientWalletId,
              currencyId: q.currencyId,
              amount: q.amount,
            },
          ],
        });
      });
    });
  }
  async refund(
    input: IRefund,
    authorize?: (walletId: string) => Promise<void>,
  ) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const original = await this.ledger.findById({ id: input.transactionId });
      const posting = original?.walletPosting;
      const checkout = (
        await this.acceptedForReceipts([input.transactionId])
      ).get(input.transactionId);
      if (
        !original ||
        posting?.operationType !== "checkout" ||
        checkout?.orderId !== input.orderId
      ) {
        throw new Error(
          "Validation error. Select the original wallet purchase receipt",
        );
      }
      if (checkout.storeId !== input.storeId) {
        throw new Error(
          "Permission error. Only the original selling Store can refund this receipt",
        );
      }
      await authorize?.(posting.recipientWalletId);
      const amount = BankPricing.amount(
        input.amount,
        posting.currencyPrecisions[original.currencyId],
      );
      const prior = await this.ledger.walletOperationByKey(
        posting.recipientWalletId,
        "refund",
        input.operationKey,
      );
      if (prior) {
        const origins = await this.allocations.refundOrigins([prior.id]);
        if (origins.get(prior.id) !== original.id || !amount.eq(prior.amount)) {
          throw new Error(
            "Conflict error. Refund key identifies different terms",
          );
        }
        return prior;
      }
      const allocations = await this.allocations.find(
        orderFilter(input.orderId),
      );
      const principal = allocations.find(
        (a) => a.transactionId === original.id && a.purpose === "purchase",
      );
      if (!principal) {
        throw new Error("Conflict error. No payment allocation to refund");
      }
      const returned = allocations
        .filter((a) => a.originalAllocationId === principal.id)
        .reduce((sum, a) => sum.plus(a.amount), new Money(0));
      const cumulative = returned.plus(amount);
      if (cumulative.gt(principal.amount)) {
        throw new Error(
          "Conflict error. Refund exceeds the unreturned purchase amount",
        );
      }
      const movements: IWalletPosting["movements"] = [
        {
          fromWalletId: posting.recipientWalletId,
          toWalletId: posting.senderWalletId,
          currencyId: posting.currencyId,
          amount: amount.toFixed(),
        },
      ];
      const charges: IWalletPosting["charges"] = [];
      const feeAllocations: {
        originalAllocationId: string;
        feeIndex: number;
        amount: string;
        currencyId: string;
        orderLineId?: string;
      }[] = [];
      for (const [index, fee] of checkout.charges.entries()) {
        if (!fee.refundable) {
          continue;
        }
        const charge = posting.charges[index];
        const originalFee = allocations.find(
          (row) =>
            row.transactionId === original.id &&
            row.purpose === "service-fee" &&
            row.feeIndex === index,
        );
        if (
          !originalFee ||
          !charge?.payerWalletId ||
          !charge.recipientWalletId
        ) {
          throw new Error("Conflict error. Original fee allocation missing");
        }
        const settled = allocations
          .filter((row) => row.originalAllocationId === originalFee.id)
          .reduce((sum, row) => sum.plus(row.amount), new Money(0));
        const target = new Money(originalFee.amount)
          .times(cumulative)
          .div(principal.amount)
          .toDecimalPlaces(
            posting.currencyPrecisions[charge.currencyId],
            Decimal.ROUND_HALF_UP,
          );
        const delta = target.minus(settled);
        if (delta.lte(0)) {
          continue;
        }
        const id = randomUUID();
        const feeIndex = charges.length;
        charges.push({
          id,
          payerWalletId: charge.recipientWalletId,
          recipientWalletId: charge.payerWalletId,
          currencyId: charge.currencyId,
          amount: delta.toFixed(),
        });
        if (charge.payerWalletId !== charge.recipientWalletId) {
          movements.push({
            fromWalletId: charge.recipientWalletId,
            toWalletId: charge.payerWalletId,
            currencyId: charge.currencyId,
            amount: delta.toFixed(),
            chargeId: id,
          });
        }
        feeAllocations.push({
          originalAllocationId: originalFee.id,
          orderLineId: originalFee.orderLineId ?? undefined,
          feeIndex,
          amount: delta.toFixed(),
          currencyId: charge.currencyId,
        });
      }
      const receipt = await this.ledger.postWalletOperation({
        operationKey: input.operationKey,
        operationType: "refund",
        purpose: "purchase-refund",
        senderWalletId: posting.recipientWalletId,
        recipientWalletId: posting.senderWalletId,
        currencyId: posting.currencyId,
        amount: amount.toFixed(),
        movements,
        charges,
      });
      await this.allocations.allocate({
        transactionId: receipt.id,
        orderId: input.orderId,
        amount: amount.toFixed(),
        currencyId: posting.currencyId,
        purpose: "refund",
        allocationKey: "refund",
        originalAllocationId: principal.id,
      });
      for (const fee of feeAllocations) {
        await this.allocations.allocate({
          ...fee,
          transactionId: receipt.id,
          orderId: input.orderId,
          purpose: "fee-refund",
          allocationKey: "fee-refund:" + fee.originalAllocationId,
        });
      }
      return receipt;
    });
  }
  async history({
    orderId,
    includeExpenses,
    sellerStoreId,
    soleSeller = false,
    permittedWorkReceiptIds = [],
  }: {
    orderId: string;
    includeExpenses: boolean;
    sellerStoreId?: string;
    soleSeller?: boolean;
    permittedWorkReceiptIds?: string[];
  }) {
    const allocations = await this.allocations.find(orderFilter(orderId));
    const visible = allocations.filter(
      (a) => includeExpenses || a.purpose !== "work-expense",
    );
    const ids = [...new Set(visible.map((row) => row.transactionId))];
    const receipts = ids.length
      ? await this.ledger.find({
          params: {
            filters: { and: [{ column: "id", method: "inArray", value: ids }] },
          },
        })
      : [];
    const [checkouts, banks] = await Promise.all([
      this.acceptedForReceipts(ids),
      this.order.module.storesToProducts.bank.acceptedForReceipts(ids),
    ]);
    const permittedWork = new Set(permittedWorkReceiptIds);
    const byReceipt = new Map(receipts.map((row) => [row.id, row]));
    const byAllocation = new Map(visible.map((row) => [row.id, row]));
    const refunded = new Map<string, Decimal>();
    for (const row of visible) {
      if (
        row.originalAllocationId &&
        (row.purpose === "refund" || row.purpose === "fee-refund")
      ) {
        refunded.set(
          row.originalAllocationId,
          (refunded.get(row.originalAllocationId) ?? new Money(0)).plus(
            row.amount,
          ),
        );
      }
    }
    const items: IMovement[] = [];
    for (const row of visible) {
      const receipt = byReceipt.get(row.transactionId);
      if (!receipt) {
        throw new Error("Conflict error. Payment allocation has no receipt");
      }
      const original = row.originalAllocationId
        ? byAllocation.get(row.originalAllocationId)
        : undefined;
      const originalReceiptId = original?.transactionId ?? receipt.id;
      const checkout = checkouts.get(originalReceiptId);
      const bank = banks.get(originalReceiptId);
      if (sellerStoreId) {
        if (row.purpose === "work-expense" || receipt.purpose === "customer-work-payment") {
          if (!permittedWork.has(receipt.id)) {
            continue;
          }
        } else {
          const storeId =
            row.purpose === "payout"
              ? bank?.payoutStoreId
              : (checkout?.storeId ?? bank?.storeId);
          if (storeId !== sellerStoreId) {
            continue;
          }
        }
      }
      const item: IMovement = {
        ...row,
        source: "wallet",
        currencyId: this.allocations.receiptCurrencyId(receipt, row),
        amount: new Money(row.amount).toFixed(),
        originalReceiptId: original?.transactionId,
      };
      if (
        row.purpose === "exchange-debit" &&
        bank &&
        bank.side !== "transfer"
      ) {
        item.exchangeTerms = {
          storeId: bank.storeId,
          sku: bank.sku,
          offerId: bank.offerId,
          versionId: bank.versionId,
          rate: bank.rate,
          side: bank.side,
          sourceCurrencyId: bank.currencyId,
          targetCurrencyId: bank.targetCurrencyId,
          debit: bank.debit,
          credit: bank.credit,
        };
      }
      if (
        checkout &&
        (row.purpose === "purchase" || row.purpose === "service-fee")
      ) {
        const fee =
          row.feeIndex === null ? undefined : checkout.charges[row.feeIndex];
        if (fee) {
          item.feePayer = fee.payer;
          item.feeRecipientStoreId =
            fee.recipientStoreId ?? checkout.bank?.storeId;
        }
        const refundable =
          row.purpose === "purchase" || fee?.refundable === true;
        const limit = refundable ? new Money(row.amount) : new Money(0);
        const returned = refunded.get(row.id) ?? new Money(0);
        item.refundableAmount = limit.toFixed();
        item.refundedAmount = returned.toFixed();
        item.remainingRefundable = limit.minus(returned).toFixed();
      }
      items.push(item);
    }
    const links = await this.order.ordersToBillingModulePaymentIntents.find(
      orderFilter(orderId),
    );
    const seen = new Set<string>();
    for (const id of new Set(
      links.map((l) => l.billingModulePaymentIntentId),
    )) {
      const intent = await this.order.paymentIntent.findById({ id });
      if (intent?.status !== "succeeded") {
        continue;
      }
      const invoices =
        await this.order.modules.billing.paymentIntentsToInvoices.find({
          params: {
            filters: {
              and: [{ column: "paymentIntentId", method: "eq", value: id }],
            },
          },
        });
      for (const link of invoices) {
        if (seen.has(link.invoiceId)) {
          continue;
        }
        const invoice = await this.order.modules.billing.invoice.findById({
          id: link.invoiceId,
        });
        if (invoice?.status !== "paid") {
          continue;
        }
        const snapshots = links.filter(
          (l) => l.billingModulePaymentIntentId === id && l.purchaseSnapshot,
        );
        const snapshot =
          snapshots.find((l) => l.purchaseSnapshot?.charge.role === "product")
            ?.purchaseSnapshot ?? snapshots[0]?.purchaseSnapshot;
        if (
          sellerStoreId &&
          (snapshot ? snapshot.charge.storeId !== sellerStoreId : !soleSeller)
        ) {
          continue;
        }
        const allocation =
          await this.order.module.ordersToBillingModuleCurrencies.find(
            orderFilter(orderId),
          );
        const legacy =
          allocation.find(
            (l) => l.billingModuleCurrencyId === intent.checkoutCurrencyId,
          ) ?? (allocation.length === 1 ? allocation[0] : undefined);
        const amount = snapshot?.orderAmount ?? legacy?.amount;
        const currencyId =
          snapshot?.currencyId ?? legacy?.billingModuleCurrencyId;
        if (!amount || !currencyId) {
          continue;
        }
        seen.add(invoice.id);
        items.push({
          id: invoice.id,
          transactionId: null,
          orderId,
          orderLineId: null,
          purpose: "purchase",
          currencyId,
          amount: new Money(amount).toFixed(),
          source: "external",
          paymentIntentId: id,
          invoiceId: invoice.id,
        });
      }
    }
    const totals: Record<
      string,
      { paid: string; refunded: string; net: string; expenses: string }
    > = {};
    for (const item of items) {
      const sums = (totals[item.currencyId] ??= {
        paid: "0",
        refunded: "0",
        net: "0",
        expenses: "0",
      });
      if (item.purpose === "purchase") {
        sums.paid = new Money(sums.paid).plus(item.amount).toFixed();
      }
      if (item.purpose === "refund") {
        sums.refunded = new Money(sums.refunded).plus(item.amount).toFixed();
      }
      if (item.purpose === "work-expense") {
        sums.expenses = new Money(sums.expenses).plus(item.amount).toFixed();
      }
      sums.net = new Money(sums.paid).minus(sums.refunded).toFixed();
    }
    return { items, totals };
  }
}

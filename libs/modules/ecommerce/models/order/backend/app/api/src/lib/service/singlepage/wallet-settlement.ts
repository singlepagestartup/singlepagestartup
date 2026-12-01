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
  actorId: string;
  payerId: string;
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
  actorId: string;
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
  chargeId?: string | null;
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
    const rows = await this.allocations.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "inArray", value: orderIds },
            { column: "purpose", method: "eq", value: "purchase" },
          ],
        },
      },
    });
    if (!rows.length) {
      return [];
    }
    const ids = [...new Set(rows.map((row) => row.transactionId))];
    const receipts = await this.ledger.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    const accepted = new Map<string, string>();
    for (const receipt of receipts) {
      const quoteId = receipt.walletPosting?.acceptedTerms.id;
      if (
        receipt.operationType === "checkout" &&
        receipt.state === "posted" &&
        typeof quoteId === "string"
      ) {
        accepted.set(quoteId, receipt.id);
      }
    }
    const checkouts = await this.order.repository.walletCheckouts(orderIds, [
      ...accepted.keys(),
    ]);
    return checkouts
      .filter((row) => row.receiptId === accepted.get(row.id))
      .map(({ id, actorId, orderId, terms }) => ({
        terms: { ...terms, id, actorId, orderId },
      }));
  }
  async hasPostedPurchase(orderId: string, buyerId: string) {
    const [allocation] = await this.allocations.find({
      params: {
        filters: {
          and: [
            { column: "orderId", method: "eq", value: orderId },
            { column: "purpose", method: "eq", value: "purchase" },
          ],
        },
      },
    });
    if (!allocation) return false;
    const receipt = await this.ledger.findById({
      id: allocation.transactionId,
    });
    return (
      receipt?.state === "posted" &&
      receipt.operationType === "checkout" &&
      receipt.actorId === buyerId &&
      receipt.walletPosting?.acceptedTerms.orderId === orderId
    );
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
        const total = receipt?.walletPosting?.acceptedTerms.amount;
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
      settlementOwnerId: settlement.ownerId,
    };
  }
  private async servicing(
    senderId: string,
    recipientId: string,
    senderOwner: string,
    recipientOwner: string,
  ) {
    const assignments = await this.assignments.current({
      walletIds: [senderId, recipientId],
      role: "servicing",
    });
    const sender = assignments.find(
      (row) => row.walletId === senderId && row.ownerId === senderOwner,
    );
    const recipient = assignments.find(
      (row) => row.walletId === recipientId && row.ownerId === recipientOwner,
    );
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
    recipientId: string,
    recipientWalletId: string,
    amount: string,
    lines: IOfferCharge[],
  ) {
    const quote = (quantity: string) =>
      this.order.module.storesToProducts.bank.quote(
        {
          actorId: input.actorId,
          offerId: input.offerId,
          senderId: input.payerId,
          recipientId,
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
      input.actorId,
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
      input.payerId,
      assignment.ownerId,
    );
    if (!servicing) {
      throw new Error(
        "Conflict error. Both selected wallets must have active service at the same bank",
      );
    }
    const bank = input.offerId
      ? await this.purchaseBankQuote(
          input,
          assignment.ownerId,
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
      ...input,
      ...purchase,
      amount,
      id: randomUUID(),
      storeTitle:
        store?.title?.en ??
        store?.title?.ru ??
        store?.adminTitle ??
        purchase.storeId,
      recipientId: assignment.ownerId,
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
      const { id, actorId, orderId, ...terms } = quote;
      await this.order.repository.insertWalletCheckout({
        id,
        actorId,
        orderId,
        terms,
      });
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
        input.actorId,
      );
      if (
        !saved ||
        saved.terms.payerId !== input.payerId ||
        saved.terms.payerWalletId !== input.payerWalletId ||
        saved.terms.currencyId !== input.currencyId
      ) {
        throw new Error(
          "Conflict error. Wallet checkout terms differ from the accepted quote",
        );
      }
      const q = {
        ...saved.terms,
        id: saved.id,
        orderId: saved.orderId,
        actorId: saved.actorId,
      };
      await callbacks.authorize?.(q);
      const previous = await this.ledger.walletOperationByKey(
        input.actorId,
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
          recipient.ownerId !== q.recipientId ||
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
            q.payerId,
            q.recipientId,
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
        const current = await this.purchase(q.orderId, q.currencyId, q.actorId);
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
            acceptedTerms: { ...q, bank: q.bank ?? null },
          });
          await this.allocations.allocate({
            orderId: q.orderId,
            transactionId: receipt.id,
            currencyId: q.currencyId,
            amount: posting.amount,
            purpose: "purchase",
            allocationKey: "purchase",
          });
          for (const charge of q.charges) {
            await this.allocations.allocate({
              orderId: q.orderId,
              transactionId: receipt.id,
              currencyId: charge.currencyId,
              amount: charge.amount,
              purpose: "service-fee",
              chargeId: charge.id,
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
          await this.order.repository.acceptWalletCheckout(q.id, receipt.id);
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
          actorId: input.actorId,
          storeId: q.servicing!.storeId,
          operationKey: input.operationKey,
          operationType: "checkout",
          purpose: "purchase",
          senderId: q.payerId,
          recipientId: q.recipientId,
          senderWalletId: q.payerWalletId,
          recipientWalletId: q.recipientWalletId,
          currencyId: q.currencyId,
          amount: q.amount,
          charges: [],
          legs: [
            {
              fromWalletId: q.payerWalletId,
              toWalletId: q.recipientWalletId,
              currencyId: q.currencyId,
              amount: q.amount,
            },
          ],
          acceptedTerms: {},
        });
      });
    });
  }
  async refund(input: IRefund, authorize?: () => Promise<void>) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      await authorize?.();
      const original = await this.ledger.findById({ id: input.transactionId });
      const posting = original?.walletPosting;
      if (
        !original ||
        !posting ||
        posting.operationType !== "checkout" ||
        posting.acceptedTerms.orderId !== input.orderId
      ) {
        throw new Error(
          "Validation error. Select the original wallet purchase receipt",
        );
      }
      if (posting.acceptedTerms.storeId !== input.storeId) {
        throw new Error(
          "Permission error. Only the original selling Store can refund this receipt",
        );
      }
      const prior = await this.ledger.walletOperationByKey(
        input.actorId,
        "refund",
        input.operationKey,
      );
      if (prior) {
        const requested = new Money(input.amount);
        if (
          prior.walletPosting?.acceptedTerms.originalReceiptId !==
            original.id ||
          !requested.eq(prior.amount)
        ) {
          throw new Error(
            "Conflict error. Refund key identifies different terms",
          );
        }
        return prior;
      }
      const currency = await this.order.modules.billing.currency.findById({
        id: original.currencyId,
      });
      if (!currency) {
        throw new Error("Not Found error. Payment currency missing");
      }
      const amount = BankPricing.amount(
        input.amount,
        currencyPrecision(currency),
      );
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
      const legs: IWalletPosting["legs"] = [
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
        chargeId: string;
        amount: string;
        currencyId: string;
        orderLineId?: string;
      }[] = [];
      const retained: {
        chargeId: string;
        amount: string;
        currencyId: string;
      }[] = [];
      for (const charge of posting.charges) {
        const originalCharge = allocations.find(
          (a) => a.transactionId === original.id && a.chargeId === charge.id,
        );
        if (
          !originalCharge ||
          !charge.payerWalletId ||
          !charge.recipientWalletId
        ) {
          throw new Error("Conflict error. Original fee allocation missing");
        }
        const settled = allocations
          .filter((a) => a.originalAllocationId === originalCharge.id)
          .reduce((sum, a) => sum.plus(a.amount), new Money(0));
        const refundable = charge.refundable === true;
        const feeCurrency = await this.order.modules.billing.currency.findById({
          id: charge.currencyId,
        });
        if (!feeCurrency) {
          throw new Error("Not Found error. Fee currency missing");
        }
        const target = refundable
          ? new Money(charge.amount)
              .times(cumulative)
              .div(principal.amount)
              .toDecimalPlaces(
                posting.currencyPrecisions?.[charge.currencyId] ??
                  currencyPrecision(feeCurrency),
                Decimal.ROUND_HALF_UP,
              )
          : new Money(0);
        const delta = target.minus(settled);
        retained.push({
          chargeId: charge.id,
          amount: new Money(charge.amount).minus(target).toFixed(),
          currencyId: charge.currencyId,
        });
        if (delta.lte(0)) {
          continue;
        }
        const id = randomUUID();
        charges.push({
          ...charge,
          id,
          originalChargeId: charge.id,
          payerWalletId: charge.recipientWalletId,
          recipientWalletId: charge.payerWalletId,
          amount: delta.toFixed(),
        });
        legs.push({
          fromWalletId: charge.recipientWalletId,
          toWalletId: charge.payerWalletId,
          currencyId: charge.currencyId,
          amount: delta.toFixed(),
          chargeId: id,
        });
        feeAllocations.push({
          originalAllocationId: originalCharge.id,
          orderLineId: originalCharge.orderLineId ?? undefined,
          chargeId: id,
          amount: delta.toFixed(),
          currencyId: charge.currencyId,
        });
      }
      const receipt = await this.ledger.postWalletOperation({
        actorId: input.actorId,
        storeId: original.storeId,
        operationKey: input.operationKey,
        operationType: "refund",
        purpose: "purchase-refund",
        senderId: posting.recipientId,
        recipientId: posting.senderId,
        senderWalletId: posting.recipientWalletId,
        recipientWalletId: posting.senderWalletId,
        currencyId: posting.currencyId,
        amount: amount.toFixed(),
        legs,
        charges,
        acceptedTerms: {
          originalReceiptId: original.id,
          storeId: input.storeId,
          orderId: input.orderId,
          retained,
        },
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
          allocationKey: fee.chargeId,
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
  }: {
    orderId: string;
    includeExpenses: boolean;
    sellerStoreId?: string;
    soleSeller?: boolean;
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
      const source = original ? byReceipt.get(original.transactionId) : receipt;
      const posting = source?.walletPosting;
      let storeId: unknown = source?.storeId;
      if (posting?.operationType === "checkout") {
        storeId = posting.acceptedTerms.storeId;
      } else if (row.purpose === "payout") {
        storeId = posting?.acceptedTerms.payoutStoreId;
      }
      if (sellerStoreId && storeId !== sellerStoreId) {
        continue;
      }
      const item: IMovement = {
        ...row,
        source: "wallet",
        currencyId: this.allocations.receiptCurrencyId(receipt, row),
        amount: new Money(row.amount).toFixed(),
        originalReceiptId: original?.transactionId,
      };
      if (
        posting?.operationType === "exchange" &&
        row.purpose === "exchange-debit"
      ) {
        const {
          sku,
          offerId,
          versionId,
          rate,
          side,
          targetCurrencyId,
          debit,
          credit,
        } = posting.acceptedTerms;
        if (
          typeof sku === "string" &&
          typeof offerId === "string" &&
          typeof versionId === "string" &&
          typeof rate === "string" &&
          (side === "bid" || side === "ask") &&
          typeof targetCurrencyId === "string" &&
          typeof debit === "string" &&
          typeof credit === "string"
        ) {
          item.exchangeTerms = {
            storeId: posting.storeId,
            sku,
            offerId,
            versionId,
            rate,
            side,
            sourceCurrencyId: posting.currencyId,
            targetCurrencyId,
            debit,
            credit,
          };
        }
      }
      if (
        posting?.operationType === "checkout" &&
        (row.purpose === "purchase" || row.purpose === "service-fee")
      ) {
        const fee = posting.charges.find(
          (charge) => charge.id === row.chargeId,
        );
        if (row.purpose === "service-fee" && fee) {
          if (fee.payer === "sender" || fee.payer === "recipient") {
            item.feePayer = fee.payer;
          }
          if (typeof fee.recipientStoreId === "string") {
            item.feeRecipientStoreId = fee.recipientStoreId;
          }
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

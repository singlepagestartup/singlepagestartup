import { isDeepStrictEqual } from "node:util";
import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type {
  ITransactionDetails,
  IWalletPosting,
} from "@sps/billing/models/transaction/sdk/model";
import type {
  IOrderExchangeTerms,
  IWalletPurchaseQuote,
} from "@sps/ecommerce/models/order/sdk/model";
import { BankPricing } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/pricing";
import type { IOfferCharge } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { walletCheckoutVariant } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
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
  paymentIntentId: string;
  operationKey: string;
}
interface IMovement {
  exchangeTerms?: IOrderExchangeTerms;
  feePayer?: "sender" | "recipient";
  feeRecipientStoreId?: string;
  originalReceiptId?: string;
  refundedAmount?: string;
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
  private get attempts() {
    return this.order.ordersToBillingModulePaymentIntents;
  }

  async paidCheckouts(orderIds: string[]) {
    const rows = await this.attempts.walletCheckouts({ orderIds });
    return rows.flatMap(({ receiptId, terms }) =>
      receiptId ? [{ terms }] : [],
    );
  }

  async acceptedForReceipts(receiptIds: string[]) {
    const rows = await this.attempts.walletCheckouts({
      receiptIds,
    });
    return new Map(
      rows.flatMap(({ receiptId, terms }) =>
        receiptId ? [[receiptId, terms] as const] : [],
      ),
    );
  }

  async hasPostedPurchase(
    orderId: string,
    ownsWallet: (walletId: string) => Promise<boolean>,
  ) {
    const rows = await this.attempts.walletCheckouts({ orderIds: [orderId] });
    const payment = rows.find((row) => row.receiptId);
    return Boolean(payment && (await ownsWallet(payment.terms.payerWalletId)));
  }
  async savedPayment(orderId: string) {
    const rows = await this.allocations.findAllocations({
      orderId,
      variants: ["purchase", "bank-quote-confirmation"],
    });
    const exchange = rows.find((row) => row.variant === "exchange-debit");
    if (exchange)
      return { amount: exchange.amount, currencyId: exchange.currencyId };
    const purchases = rows.filter((row) => row.variant === "purchase");
    if (purchases.length) {
      const confirmed = await this.acceptedForReceipts(
        purchases.map((row) => row.transactionId),
      );
      const checkout = [...confirmed.values()].find(
        (quote) => quote.orderId === orderId,
      );
      if (checkout)
        return { amount: checkout.amount, currencyId: checkout.currencyId };
      const currencyId = purchases[0].currencyId;
      if (purchases.every((row) => row.currencyId === currencyId)) {
        return {
          amount: purchases
            .reduce((sum, row) => sum.plus(row.amount), new Money(0))
            .toFixed(),
          currencyId,
        };
      }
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
      const attempts = await this.attempts.walletCheckouts({
        orderIds: [input.orderId],
      });
      const work = quote.work
        ? await this.order.work.findByOrder(input.orderId)
        : undefined;
      const fixedResult = work?.workPricing?.mode === "fixed-result";
      const termsForComparison = (terms: IWalletPurchaseQuote) => {
        const { id, expiresAt, bank, charges, ...purchase } = terms;
        return JSON.parse(
          JSON.stringify({
            ...purchase,
            bankVersion: bank?.versionId,
            charges: charges.map(({ id, ...charge }) => charge),
          }),
        );
      };
      for (const attempt of attempts) {
        const { terms } = attempt;
        if (attempt.status !== "requires_confirmation") {
          continue;
        }
        const sameMethod =
          terms.payerWalletId === input.payerWalletId &&
          terms.currencyId === input.currencyId &&
          terms.bank?.offerId === input.offerId;
        if (!sameMethod && !fixedResult) {
          continue;
        }
        if (
          fixedResult &&
          !sameMethod &&
          Date.parse(terms.expiresAt) > Date.now()
        ) {
          throw new Error(
            "Conflict error. The fixed result already has a pending wallet invoice",
          );
        }
        if (
          sameMethod &&
          Date.parse(terms.expiresAt) > Date.now() &&
          isDeepStrictEqual(
            termsForComparison(terms),
            termsForComparison(quote),
          )
        ) {
          return terms;
        }
        await this.cancelAttempt(terms, attempt.invoiceId);
      }
      const payment = await this.order.paymentIntent.prepareWalletPayment({
        amount: quote.amount,
        currencyId: quote.currencyId,
      });
      quote.id = payment.id;
      if (quote.bank) quote.bank.id = payment.id;
      await this.attempts.bindWalletCheckout(quote);
      return quote;
    });
  }

  async assertExternalPaymentAvailableForFixedResult(orderId: string) {
    const attempts = await this.attempts.walletCheckouts({
      orderIds: [orderId],
    });
    for (const attempt of attempts) {
      if (attempt.status !== "requires_confirmation") {
        continue;
      }
      if (Date.parse(attempt.terms.expiresAt) > Date.now()) {
        throw new Error(
          "Conflict error. The fixed result already has a pending wallet invoice",
        );
      }
      await this.cancelAttempt(attempt.terms, attempt.invoiceId);
      await this.attempts.releaseWalletCheckoutSelection(attempt.terms.id);
    }
  }
  private async cancelAttempt(terms: IWalletPurchaseQuote, invoiceId: string) {
    await this.order.paymentIntent.finishWalletPayment({
      paymentIntentId: terms.id,
      invoiceId,
      receiptId: null,
      amount: terms.amount,
    });
  }

  async cancelPrepared(orderId: string) {
    return this.order.repository.withLifecycleLock(orderId, async () => {
      const attempts = await this.attempts.walletCheckouts({
        orderIds: [orderId],
      });
      for (const attempt of attempts) {
        if (attempt.status === "requires_confirmation") {
          await this.cancelAttempt(attempt.terms, attempt.invoiceId);
        } else if (attempt.status !== "canceled") {
          continue;
        }
        await this.attempts.releaseWalletCheckoutSelection(attempt.terms.id);
      }
    });
  }

  private async payable(orderId: string) {
    const [order, work, attempts, allocations] = await Promise.all([
      this.order.findById({ id: orderId }),
      this.order.repository.fulfillmentForOrder(orderId),
      this.order.ordersToBillingModulePaymentIntents.find(orderFilter(orderId)),
      this.allocations.findAllocations({ orderId, variants: ["purchase"] }),
    ]);
    const accepted =
      order?.type === "history" &&
      order.status === "delivering" &&
      work?.kind === "individual-service" &&
      work.state === "awaiting-payment" &&
      Boolean(
        work.acceptedFileId ||
        (work.workPricing?.mode === "fixed-result" && work.workPurchaseQuote),
      ) &&
      !work.paid;
    const newCart = order?.type === "cart" && order.status === "new";
    return (
      (newCart || accepted) &&
      !attempts.some((attempt) => attempt.variant !== walletCheckoutVariant) &&
      !allocations.some((a) => a.variant === "purchase")
    );
  }
  private async assertUnpaid(orderId: string) {
    if (!(await this.payable(orderId))) {
      throw new Error(
        "Conflict error. The order already has a payment attempt or is no longer payable",
      );
    }
  }
  protected purchaseAllocations(
    quote: IWalletPurchaseQuote,
    principal: string,
  ) {
    const separatelyPaid = new Set(
      quote.charges
        .filter((fee) => fee.payer === "sender" && fee.orderLineId)
        .map((fee) => fee.orderLineId),
    );
    const lines = quote.lines.filter(
      (line) => !line.lineId || !separatelyPaid.has(line.lineId),
    );
    if (lines.some((line) => !line.lineId))
      throw new Error(
        "Conflict error. The accepted purchase needs its order lines",
      );
    const sum = lines.reduce(
      (total, line) => total.plus(line.amount),
      new Money(0),
    );
    const difference = new Money(principal).minus(sum);
    // An accepted fixed-price work result can replace the catalog price of its product.
    const products = lines.filter((line) => line.role === "product");
    if (!difference.isZero() && !(quote.work && products.length === 1))
      throw new Error(
        "Conflict error. The purchase lines do not match the posted principal",
      );
    return lines.flatMap((line) => {
      const amount = new Money(line.amount).plus(
        line === products[0] ? difference : 0,
      );
      if (amount.isNegative())
        throw new Error("Conflict error. Invalid accepted purchase price");
      return amount.isZero()
        ? []
        : [{ orderLineId: line.lineId!, amount: amount.toFixed() }];
    });
  }
  async pay(
    input: IPay,
    callbacks: {
      authorize?: (quote: IWalletPurchaseQuote) => Promise<void>;
      onPaid?: (orderId: string) => Promise<void>;
    } = {},
  ) {
    return this.order.repository.withLifecycleLock(input.orderId, async () => {
      const attempts = await this.attempts.walletCheckouts({
        orderIds: [input.orderId],
      });
      const saved = attempts.find(
        ({ terms }) => terms.id === input.paymentIntentId,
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
      if (saved.status !== "requires_confirmation") {
        throw new Error(
          "Conflict error. Wallet payment attempt is already closed",
        );
      }
      await this.assertUnpaid(q.orderId);
      if (!q.work) {
        const currencies =
          await this.order.module.ordersToBillingModuleCurrencies.find(
            orderFilter(q.orderId),
          );
        if (
          currencies.length &&
          !currencies.some(
            (row) => row.billingModuleCurrencyId === q.currencyId,
          )
        ) {
          throw new Error(
            "Conflict error. Cart currency changed after checkout preview",
          );
        }
      }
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
          await this.order.paymentIntent.finishWalletPayment({
            paymentIntentId: q.id,
            invoiceId: saved.invoiceId,
            receiptId: receipt.id,
            amount: q.amount,
          });
          this.purchaseAllocations(q, receipt.amount);
          await this.allocations.create({
            data: {
              orderId: q.orderId,
              transactionId: receipt.id,
              variant: "purchase",
            },
          });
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
    const allocations = await this.allocations.findAllocations({ orderId });
    const visible = allocations.filter(
      (a) => includeExpenses || a.variant !== "work-expense",
    );
    const ids = [...new Set(visible.map((row) => row.transactionId))];
    const refundOrigins = await this.allocations.refundOrigins(
      visible
        .filter((row) => row.variant === "refund")
        .map((row) => row.transactionId),
    );
    const sourceIds = [...new Set([...ids, ...refundOrigins.values()])];
    const receiptRead: Promise<ITransactionDetails[]> | ITransactionDetails[] =
      sourceIds.length
        ? this.ledger.find({
            params: {
              filters: {
                and: [{ column: "id", method: "inArray", value: sourceIds }],
              },
            },
          })
        : [];
    const [receipts, checkouts, banks] = await Promise.all([
      receiptRead,
      this.acceptedForReceipts(sourceIds),
      this.order.module.storesToProducts.bank.acceptedForReceipts(sourceIds),
    ]);
    const permittedWork = new Set(permittedWorkReceiptIds);
    const byReceipt = new Map<string, ITransactionDetails>(
      receipts.map((row) => [row.id, row] as const),
    );
    const items: IMovement[] = [];
    for (const row of visible) {
      const receipt = byReceipt.get(row.transactionId);
      if (!receipt)
        throw new Error("Conflict error. Payment allocation has no receipt");
      const originalReceiptId = refundOrigins.get(receipt.id);
      const checkout = checkouts.get(originalReceiptId ?? receipt.id);
      const bank = banks.get(originalReceiptId ?? receipt.id);
      if (sellerStoreId) {
        if (
          row.variant === "work-expense" ||
          receipt.purpose === "customer-work-payment"
        ) {
          if (!permittedWork.has(receipt.id)) {
            continue;
          }
        } else {
          const storeId =
            row.variant === "payout"
              ? bank?.payoutStoreId
              : (checkout?.storeId ?? bank?.storeId);
          if (storeId !== sellerStoreId) {
            continue;
          }
        }
      }
      const item: IMovement = {
        ...row,
        purpose: row.variant,
        source: "wallet",
        currencyId: row.currencyId,
        amount: new Money(row.amount).toFixed(),
        originalReceiptId,
      };
      if (
        row.variant === "exchange-debit" &&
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
      if (checkout && row.variant === "purchase") {
        for (const line of this.purchaseAllocations(checkout, receipt.amount)) {
          items.push({ ...item, ...line, id: row.id + ":" + line.orderLineId });
        }
      } else {
        items.push(item);
      }
      if (row.variant === "purchase" || row.variant === "refund") {
        const original = originalReceiptId
          ? byReceipt.get(originalReceiptId)
          : receipt;
        for (const fee of receipt.walletPosting?.charges ?? []) {
          const terms = this.order.module.storesToProducts.bank.chargeForLabel(
            checkout?.charges ?? [],
            fee.id,
            original?.walletPosting?.charges ?? [],
          );
          items.push({
            ...item,
            id: row.id + ":" + fee.id,
            purpose: row.variant === "refund" ? "fee-refund" : "service-fee",
            amount: fee.amount,
            currencyId: fee.currencyId,
            chargeId: fee.id,
            orderLineId: terms?.orderLineId ?? null,
            feePayer: terms?.payer,
            feeRecipientStoreId:
              terms?.recipientStoreId ?? checkout?.bank?.storeId,
          });
        }
      }
    }
    for (const row of items.filter((item) => item.originalReceiptId)) {
      const originals = items.filter(
        (original) =>
          original.transactionId === row.originalReceiptId &&
          original.currencyId === row.currencyId &&
          original.purpose ===
            (row.purpose === "fee-refund" ? "service-fee" : "purchase") &&
          (!row.orderLineId || original.orderLineId === row.orderLineId) &&
          original.chargeId === row.chargeId,
      );
      if (originals.length === 1) {
        const original = originals[0];
        original.refundedAmount = new Money(original.refundedAmount ?? 0)
          .plus(row.amount)
          .toFixed();
      }
    }
    const links = await this.order.ordersToBillingModulePaymentIntents.find(
      orderFilter(orderId),
    );
    const seen = new Set<string>();
    for (const id of new Set(
      links.map((l) => l.billingModulePaymentIntentId),
    )) {
      const intent = await this.order.paymentIntent.findById({ id });
      if (
        intent?.status !== "succeeded" ||
        intent.checkoutProvider === "wallet"
      ) {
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

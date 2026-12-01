import { randomUUID } from "node:crypto";
import { z } from "zod";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type { IWalletPosting } from "@sps/billing/models/transaction/sdk/model";
import type {
  IBankPublication,
  IBankQuoteRequest,
  IBankQuote,
  IBankCharge,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { BankPricing } from "./pricing";
import type { Service as Offers } from "../index";

export interface IBankConfirmCallbacks {
  authorize?: (quote: IBankQuote) => Promise<void>;
  onExchangeOrder?: (orderId: string) => Promise<void>;
}
export class BankOffers {
  constructor(private readonly offers: Offers) {}
  private get assignments() {
    return this.offers.module.storesToBillingModuleWallets;
  }
  private get billing() {
    return this.offers.modules.billing;
  }
  async publish(input: IBankPublication) {
    const fee = z
      .object({
        kind: z.enum(["fixed", "percentage"]),
        basis: z.enum(["source", "target"]),
        payer: z.enum(["sender", "recipient"]),
        value: z.string(),
        refundable: z.boolean(),
        recipientStoreId: z.uuid().optional(),
        offerId: z.uuid().optional(),
      })
      .strict();
    const terms = z
      .object({
        actorId: z.uuid(),
        storeId: z.uuid(),
        offerId: z.uuid(),
        currencyId: z.uuid().optional(),
        pairId: z.uuid().optional(),
        bid: z.string().optional(),
        ask: z.string().optional(),
        fees: z.array(fee).max(64),
        quoteSeconds: z.number().int().min(1).max(86400),
        sourceObservationId: z.uuid().optional(),
        validUntil: z.iso.datetime({ offset: true }).optional(),
      })
      .strict()
      .parse(input);
    if (
      Boolean(terms.pairId) === Boolean(terms.currencyId) ||
      (!terms.pairId && (terms.bid || terms.ask || terms.sourceObservationId))
    ) {
      throw new Error(
        "Validation error. Choose one currency for a transfer or a pair for an exchange",
      );
    }
    const offer = await this.offers.findById({ id: terms.offerId });
    const product =
      offer &&
      (await this.offers.module.product.findById({ id: offer.productId }));
    if (
      !offer ||
      offer.storeId !== terms.storeId ||
      product?.kind !== "service" ||
      product.type !== "one_off"
    ) {
      throw new Error(
        "Validation error. Publish a one-off service SKU of this Store",
      );
    }
    for (const fee of terms.fees) {
      BankPricing.amount(fee.value, 18, true);
      if (fee.offerId) {
        const service = await this.offers.findById({ id: fee.offerId });
        if (
          !service ||
          service.storeId !== (fee.recipientStoreId ?? terms.storeId)
        ) {
          throw new Error(
            "Validation error. The fee service must belong to its provider Store",
          );
        }
      }
    }
    const bid =
      terms.bid !== undefined ? BankPricing.amount(terms.bid, 18) : undefined;
    const ask =
      terms.ask !== undefined ? BankPricing.amount(terms.ask, 18) : undefined;
    if (bid && ask && bid.gt(ask)) {
      throw new Error("Validation error. Bid exceeds ask");
    }
    let pair;
    if (terms.pairId) {
      pair = await this.billing.currency.currencyPair(terms.pairId);
      if (!pair) {
        throw new Error("Not Found error. Currency pair not found");
      }
    }
    const baseCurrencyId = pair?.baseCurrencyId ?? terms.currencyId;
    const quoteCurrencyId = pair?.quoteCurrencyId ?? terms.currencyId;
    if (
      !baseCurrencyId ||
      !quoteCurrencyId ||
      !(await this.billing.currency.findById({ id: baseCurrencyId }))
    ) {
      throw new Error("Not Found error. Currency not found");
    }
    const validUntil = terms.validUntil
      ? new Date(terms.validUntil)
      : undefined;
    if (validUntil && validUntil <= new Date()) {
      throw new Error("Validation error. Offer expiry must be in the future");
    }
    if (terms.sourceObservationId) {
      const observation = await this.billing.currenciesToCurrencies.findById({
        id: terms.sourceObservationId,
      });
      if (
        !observation ||
        observation.baseCurrencyId !== baseCurrencyId ||
        observation.quoteCurrencyId !== quoteCurrencyId
      ) {
        throw new Error(
          "Validation error. Reference observation belongs to another currency pair",
        );
      }
    }
    return this.offers.repository.atomic(async () => {
      const current = await this.offers.repository.lockOffer(offer.id);
      if (
        !current ||
        current.sku !== offer.sku ||
        current.storeId !== offer.storeId ||
        current.productId !== offer.productId
      ) {
        throw new Error("Conflict error. Offer changed during publication");
      }
      const startsAt = new Date();
      await this.offers.repository.closeBankVersions(offer.id, startsAt);
      const version = await this.offers.repository.insertBankVersion({
        actorId: terms.actorId,
        storeId: offer.storeId,
        offerId: offer.id,
        sku: offer.sku,
        pairId: terms.pairId,
        baseCurrencyId,
        quoteCurrencyId,
        bid: bid?.toFixed(),
        ask: ask?.toFixed(),
        fees: terms.fees,
        quoteSeconds: terms.quoteSeconds,
        sourceObservationId: terms.sourceObservationId,
        validUntil,
        startsAt,
      });
      // Touch the owning offer so cached catalog and price history reads are invalidated.
      await this.offers.update({ id: offer.id, data: {} });
      return version;
    });
  }
  servicingStoreIds(storeId?: string) {
    return this.offers.repository.servicingStoreIds(storeId);
  }
  forStore(storeId: string, offerId?: string) {
    return this.offers.repository.bankVersions({
      storeId,
      offerId,
      active: true,
    });
  }
  history(filter: {
    storeId: string;
    offerId?: string;
    at?: string;
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const range = z
      .object({
        storeId: z.uuid(),
        offerId: z.uuid().optional(),
        at: z.coerce.date().optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
        limit: z.number().int().positive().max(1000).optional(),
      })
      .parse(filter);
    return this.offers.repository.bankVersions(range);
  }
  async available({
    walletId,
    recipientWalletId,
  }: {
    walletId: string;
    recipientWalletId?: string;
  }) {
    const [bank] = await this.assignments.current({
      walletId,
      role: "servicing",
    });
    if (!bank) {
      return [];
    }
    if (recipientWalletId) {
      const [recipient] = await this.assignments.current({
        walletId: recipientWalletId,
        role: "servicing",
      });
      if (recipient?.storeId !== bank.storeId) {
        return [];
      }
    }
    const [versions, sender, recipient] = await Promise.all([
      this.forStore(bank.storeId),
      this.billing.wallet.findById({ id: walletId }),
      this.billing.wallet.findById({ id: recipientWalletId ?? walletId }),
    ]);
    const source = sender?.allowedCurrencyIds ?? [];
    const target = recipient?.allowedCurrencyIds ?? [];
    return versions.filter((v) =>
      v.pairId
        ? (source.includes(v.baseCurrencyId) &&
            target.includes(v.quoteCurrencyId) &&
            v.bid) ||
          (source.includes(v.quoteCurrencyId) &&
            target.includes(v.baseCurrencyId) &&
            v.ask)
        : source.includes(v.baseCurrencyId) &&
          target.includes(v.baseCurrencyId),
    );
  }
  private async walletCurrency(
    walletId: string,
    currencyId: string,
    recipient = false,
  ) {
    const wallet = await this.billing.wallet.findById({ id: walletId });
    if (!wallet?.allowedCurrencyIds?.includes(currencyId)) {
      if (recipient && wallet) {
        const ids = wallet.allowedCurrencyIds ?? [];
        const currencies = ids.length
          ? await this.billing.currency.find({
              params: {
                filters: {
                  and: [{ column: "id", method: "inArray", value: ids }],
                },
              },
            })
          : [];
        const codes = currencies.map(({ slug }) => slug.toUpperCase()).sort();
        if (codes.length) {
          throw new Error(
            "Validation error. Recipient wallet accepts: " + codes.join(", "),
          );
        }
        throw new Error(
          "Validation error. Recipient wallet has no configured currencies",
        );
      }
      throw new Error(
        "Validation error. The selected wallet does not accept this currency",
      );
    }
  }
  async quote(
    input: IBankQuoteRequest,
    fixPrincipal = false,
  ): Promise<IBankQuote> {
    const request = z
      .object({
        actorId: z.uuid(),
        payoutStoreId: z.uuid().optional(),
        senderId: z.uuid(),
        recipientId: z.uuid(),
        senderWalletId: z.uuid(),
        recipientWalletId: z.uuid(),
        storeId: z.uuid().optional(),
        offerId: z.uuid().optional(),
        currencyId: z.uuid(),
        targetCurrencyId: z.uuid(),
        quantity: z.string(),
        operationType: z.enum(["transfer", "exchange"]),
        mode: z.enum(["debit", "credit"]),
        purpose: z.string().trim().min(1).max(180),
      })
      .strict()
      .parse(input);
    const [sender, recipient] = await Promise.all([
      this.assignments.current({
        walletId: request.senderWalletId,
        role: "servicing",
      }),
      this.assignments.current({
        walletId: request.recipientWalletId,
        role: "servicing",
      }),
    ]);
    const bank = sender[0];
    const payee = recipient[0];
    if (
      !bank ||
      !payee ||
      bank.storeId !== payee.storeId ||
      (request.storeId && request.storeId !== bank.storeId) ||
      bank.ownerId !== request.senderId ||
      payee.ownerId !== request.recipientId
    ) {
      throw new Error(
        "Conflict error. Both selected wallets must have active service at the same bank",
      );
    }
    const transfer = request.operationType === "transfer";
    if (
      transfer !== (request.currencyId === request.targetCurrencyId) ||
      transfer === (request.senderWalletId === request.recipientWalletId)
    ) {
      throw new Error(
        "Validation error. Transfer between distinct wallets in one currency or exchange inside one wallet",
      );
    }
    let payoutAssignmentId: string | undefined;
    if (request.purpose === "payout") {
      if (!transfer || !request.payoutStoreId) {
        throw new Error(
          "Validation error. A payout requires a transfer from an identified Store",
        );
      }
      const accounts = await this.assignments.current({
        storeId: request.payoutStoreId,
        currencyId: request.currencyId,
        walletId: request.senderWalletId,
      });
      const account = accounts.find(
        (row) =>
          row.ownerId === request.senderId &&
          (row.role === "revenue" || row.role === "bank-settlement"),
      );
      if (!account) {
        throw new Error(
          "Permission error. Select the payout Store's own settlement wallet",
        );
      }
      payoutAssignmentId = account.id;
    } else if (request.payoutStoreId) {
      throw new Error(
        "Validation error. A payout Store applies only to payouts",
      );
    }
    const [from, to, versions] = await Promise.all([
      this.billing.currency.findById({ id: request.currencyId }),
      this.billing.currency.findById({ id: request.targetCurrencyId }),
      this.forStore(bank.storeId, request.offerId),
      this.walletCurrency(request.senderWalletId, request.currencyId),
      this.walletCurrency(
        request.recipientWalletId,
        request.targetCurrencyId,
        true,
      ),
    ]);
    if (!from || !to) {
      throw new Error("Not Found error. Currency not found");
    }
    const eligible = versions.filter((v) =>
      transfer
        ? !v.pairId && v.baseCurrencyId === from.id
        : v.pairId &&
          ((v.baseCurrencyId === from.id &&
            v.quoteCurrencyId === to.id &&
            v.bid) ||
            (v.quoteCurrencyId === from.id &&
              v.baseCurrencyId === to.id &&
              v.ask)),
    );
    if (eligible.length !== 1) {
      throw new Error(
        "Conflict error. Select one published bank offer with an open side for these currencies",
      );
    }
    const v = eligible[0];
    const side = transfer
      ? "transfer"
      : v.baseCurrencyId === from.id
        ? "bid"
        : "ask";
    const rate = side === "transfer" ? "1" : v[side]!;
    const offer = await this.offers.findById({ id: v.offerId });
    if (!offer || offer.storeId !== v.storeId || offer.sku !== v.sku) {
      throw new Error("Conflict error. The published Store SKU changed");
    }
    const sourcePrecision = currencyPrecision(from);
    const targetPrecision = currencyPrecision(to);
    const amounts = new BankPricing({
      ...request,
      fees: v.fees,
      rate,
      side,
      sourcePrecision,
      targetPrecision,
    }).calculate(request.quantity, fixPrincipal ? "principal" : request.mode);
    const charges: IBankCharge[] = [];
    for (const charge of amounts.charges) {
      if (charge.amount === "0") {
        continue;
      }
      const assignment = await this.assignments.settlement(
        charge.recipientStoreId ?? bank.storeId,
        "commission",
        charge.currencyId,
      );
      if (!assignment) {
        throw new Error(
          "Conflict error. The service provider has no commission wallet in this currency",
        );
      }
      const payerWalletId =
        charge.payer === "sender"
          ? request.senderWalletId
          : request.recipientWalletId;
      if (payerWalletId === assignment.walletId) {
        throw new Error(
          "Validation error. Fee recipient must differ from its payer",
        );
      }
      await Promise.all([
        this.walletCurrency(payerWalletId, charge.currencyId),
        this.walletCurrency(assignment.walletId, charge.currencyId),
      ]);
      charges.push({
        ...charge,
        id: randomUUID(),
        payerWalletId,
        recipientWalletId: assignment.walletId,
        recipientAssignmentId: assignment.id,
        offerId: charge.offerId ?? v.offerId,
        recipientStoreId: assignment.storeId,
      });
    }
    let exchangeSourceAssignmentId: string | undefined;
    let exchangeTargetAssignmentId: string | undefined;
    if (!transfer) {
      const [source, target] = await Promise.all([
        this.assignments.settlement(bank.storeId, "exchange", from.id),
        this.assignments.settlement(bank.storeId, "exchange", to.id),
      ]);
      if (
        !source ||
        !target ||
        source.walletId !== target.walletId ||
        source.walletId === bank.walletId
      ) {
        throw new Error(
          "Conflict error. Both exchange currencies must be assigned to the same bank settlement wallet",
        );
      }
      await Promise.all([
        this.walletCurrency(source.walletId, from.id),
        this.walletCurrency(target.walletId, to.id),
      ]);
      exchangeSourceAssignmentId = source.id;
      exchangeTargetAssignmentId = target.id;
    }
    const issuedAt = Date.now();
    const confirmationDeadline = issuedAt + v.quoteSeconds * 1000;
    const expiresAt = v.validUntil
      ? Math.min(confirmationDeadline, v.validUntil.getTime())
      : confirmationDeadline;
    if (expiresAt <= issuedAt) {
      throw new Error(
        "Conflict error. The bank offer expired while preparing the quote",
      );
    }
    const terms: IBankQuote = {
      ...request,
      ...amounts,
      charges,
      id: randomUUID(),
      storeId: bank.storeId,
      offerId: v.offerId,
      sku: v.sku,
      productId: offer.productId,
      versionId: v.id,
      pairId: v.pairId,
      side,
      rate,
      sourcePrecision,
      targetPrecision,
      sourceObservationId: v.sourceObservationId,
      publishedAt: v.startsAt.toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),
      payoutAssignmentId,
      senderAssignmentId: bank.id,
      recipientAssignmentId: payee.id,
      exchangeSourceAssignmentId,
      exchangeTargetAssignmentId,
    };
    if (fixPrincipal) {
      return terms;
    }
    const { id, actorId, versionId, ...snapshot } = terms;
    await this.offers.repository.insertBankQuote({
      id,
      actorId,
      versionId,
      terms: snapshot,
    });
    return terms;
  }
  async lockedPosting<T>(
    quote: IBankQuote,
    operationKey: string,
    run: (posting: IWalletPosting) => Promise<T>,
  ) {
    const ids = [
      quote.payoutAssignmentId,
      quote.senderAssignmentId,
      quote.recipientAssignmentId,
      quote.exchangeSourceAssignmentId,
      quote.exchangeTargetAssignmentId,
      ...quote.charges.map((c) => c.recipientAssignmentId),
    ].filter((id): id is string => Boolean(id));
    const read = () =>
      this.assignments.find({
        params: {
          filters: {
            and: [
              { column: "id", method: "inArray", value: [...new Set(ids)] },
            ],
          },
        },
      });
    const assignments = await read();
    const scopes = assignments.map((assignment) =>
      this.assignments.scope(assignment),
    );
    return this.assignments.withAssignmentLocks(scopes, async () => {
      const active = new Map(
        (await read()).filter((a) => !a.endsAt).map((a) => [a.id, a]),
      );
      if (
        ids.some((id) => !active.has(id)) ||
        Date.parse(quote.expiresAt) <= Date.now()
      ) {
        throw new Error(
          "Conflict error. The quote expired or its bank assignment changed",
        );
      }
      const source = active.get(quote.exchangeSourceAssignmentId!);
      const target = active.get(quote.exchangeTargetAssignmentId!);
      const recipientWalletId = source?.walletId ?? quote.recipientWalletId;
      const legs: IWalletPosting["legs"] = [
        {
          fromWalletId: quote.senderWalletId,
          toWalletId: recipientWalletId,
          currencyId: quote.currencyId,
          amount: quote.sourceAmount,
        },
      ];
      if (target) {
        legs.push({
          fromWalletId: target.walletId,
          toWalletId: quote.recipientWalletId,
          currencyId: quote.targetCurrencyId,
          amount: quote.targetAmount,
        });
      }
      for (const charge of quote.charges) {
        if (charge.payerWalletId !== charge.recipientWalletId) {
          legs.push({
            fromWalletId: charge.payerWalletId,
            toWalletId: charge.recipientWalletId,
            currencyId: charge.currencyId,
            amount: charge.amount,
            chargeId: charge.id,
          });
        }
      }
      return run({
        actorId: quote.actorId,
        storeId: quote.storeId,
        operationType: quote.operationType,
        operationKey,
        purpose: quote.purpose,
        senderId: quote.senderId,
        recipientId: source?.ownerId ?? quote.recipientId,
        senderWalletId: quote.senderWalletId,
        recipientWalletId,
        currencyId: quote.currencyId,
        amount: quote.sourceAmount,
        legs,
        charges: quote.charges,
        acceptedTerms: { ...quote },
      });
    });
  }
  async confirm(
    input: { actorId: string; quoteId: string; operationKey: string },
    callbacks: IBankConfirmCallbacks = {},
  ) {
    return this.offers.repository.atomic(async () => {
      const accepted = await this.offers.repository.bankQuote(
        input.quoteId,
        input.actorId,
        true,
      );
      if (!accepted) {
        throw new Error("Not Found error. Quote not found");
      }
      const q = {
        ...accepted.terms,
        id: accepted.id,
        actorId: accepted.actorId,
        versionId: accepted.versionId,
      };
      await callbacks.authorize?.(q);
      if (accepted.receiptId) {
        const receipt = await this.billing.transaction.findById({
          id: accepted.receiptId,
        });
        if (!receipt) {
          throw new Error("Conflict error. Accepted quote receipt missing");
        }
        if (receipt.operationKey !== input.operationKey) {
          throw new Error(
            "Conflict error. The quote was confirmed under a different key",
          );
        }
        const orderId = receipt.walletPosting?.acceptedTerms.orderId;
        return {
          receipt,
          orderId: typeof orderId === "string" ? orderId : null,
          quote: q,
        };
      }

      const ledger = this.billing.transaction;
      await ledger.repository.lockOperation(
        input.actorId,
        q.operationType,
        input.operationKey,
      );
      const prior = await ledger.walletOperationByKey(
        input.actorId,
        q.operationType,
        input.operationKey,
      );
      if (prior) {
        const original = prior.walletPosting?.acceptedTerms;
        const fields = [
          "storeId",
          "offerId",
          "versionId",
          "senderId",
          "recipientId",
          "senderWalletId",
          "recipientWalletId",
          "currencyId",
          "targetCurrencyId",
          "mode",
          "quantity",
          "purpose",
          "payoutStoreId",
          "payoutAssignmentId",
          "senderAssignmentId",
          "recipientAssignmentId",
          "exchangeSourceAssignmentId",
          "exchangeTargetAssignmentId",
        ] as const;
        const fees = (entry: IBankQuote) =>
          entry.charges.map((charge) => [
            charge.currencyId,
            charge.amount,
            charge.recipientAssignmentId,
            charge.payerWalletId,
          ]);
        if (
          !original ||
          !Array.isArray(original.charges) ||
          fields.some((field) => original[field] !== q[field]) ||
          JSON.stringify(fees(original as unknown as IBankQuote)) !==
            JSON.stringify(fees(q))
        ) {
          throw new Error(
            "Conflict error. Wallet operation key identifies different terms",
          );
        }
        const orderId =
          typeof original.orderId === "string" ? original.orderId : undefined;
        await this.offers.repository.acceptBankQuote(q.id, prior.id);
        return { receipt: prior, orderId: orderId ?? null, quote: q };
      }

      return this.lockedPosting(q, input.operationKey, async (posting) => {
        let orderId: string | undefined;
        if (q.operationType === "exchange") {
          const orders = await this.offers.module.orderService();
          const orderLines = await this.offers.module.orderLines();
          const order = await orders.create({
            data: {
              status: "paid",
              type: "history",
              variant: "currency-exchange",
            },
          });
          orderId = order.id;
          const storeOrders = await this.offers.module.storeOrders();
          await storeOrders.create({ data: { orderId, storeId: q.storeId } });
          await orderLines.create({
            data: {
              orderId,
              productId: q.productId,
              offerId: q.offerId,
              quantity: 1,
              quoteVersion: q.versionId,
            },
          });
          await this.offers.module.ordersToBillingModuleCurrencies.create({
            data: {
              orderId,
              billingModuleCurrencyId: q.currencyId,
              amount: q.debit,
            },
          });
          await callbacks.onExchangeOrder?.(orderId);
          posting.acceptedTerms.orderId = orderId;
        }
        const receipt =
          await this.billing.transaction.postWalletOperation(posting);
        if (orderId) {
          const allocations =
            this.offers.module.ordersToBillingModuleTransactions;
          await allocations.allocate({
            orderId,
            transactionId: receipt.id,
            amount: q.debit,
            currencyId: q.currencyId,
            purpose: "exchange-debit",
            allocationKey: "exchange-debit",
          });
          await allocations.allocate({
            orderId,
            transactionId: receipt.id,
            amount: q.credit,
            currencyId: q.targetCurrencyId,
            purpose: "exchange-credit",
            allocationKey: "exchange-credit",
          });
        }
        await this.offers.repository.acceptBankQuote(q.id, receipt.id);
        return { receipt, orderId: orderId ?? null, quote: q };
      });
    });
  }
}

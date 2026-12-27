import { randomUUID } from "node:crypto";
import { z } from "zod";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type {
  IWalletCharge,
  IWalletPosting,
} from "@sps/billing/models/transaction/sdk/model";
import type {
  IBankPublication,
  IBankQuoteRequest,
  IBankQuote,
  IBankCharge,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { BankPricing } from "../../startup/bank/pricing";
import type { Service as Offers } from "../index";

export interface IBankConfirmCallbacks {
  authorize?: (quote: IBankQuote) => Promise<void>;
  beforePosting?: (q: IBankQuote) => Promise<void>;
  onPosted?: (transactionId: string) => Promise<void>;
  onExchangeOrder?: (orderId: string) => Promise<void>;
}
export class BankOffers {
  constructor(protected readonly offers: Offers) {}
  private get assignments() {
    return this.offers.module.storesToBillingModuleWallets;
  }
  private get billing() {
    return this.offers.modules.billing;
  }
  async publish(input: IBankPublication) {
    const fee = z
      .object({
        side: z.enum(["bid", "ask"]).optional(),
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
        storeId: z.uuid(),
        offerId: z.uuid(),
        currencyId: z.uuid().optional(),
        baseCurrencyId: z.uuid().optional(),
        quoteCurrencyId: z.uuid().optional(),
        bid: z.string().optional(),
        ask: z.string().optional(),
        fees: z.array(fee).max(64),
        quoteSeconds: z.number().int().min(1).max(86400),
        validUntil: z.iso.datetime({ offset: true }).optional(),
      })
      .strict()
      .parse(input);
    const baseCurrencyId = terms.baseCurrencyId ?? terms.currencyId;
    const quoteCurrencyId = terms.quoteCurrencyId ?? terms.currencyId;
    if (
      !baseCurrencyId ||
      !quoteCurrencyId ||
      (terms.currencyId
        ? Boolean(
            terms.baseCurrencyId ||
            terms.quoteCurrencyId ||
            terms.bid ||
            terms.ask,
          )
        : baseCurrencyId === quoteCurrencyId)
    ) {
      throw new Error(
        "Validation error. Select one transfer currency or two distinct exchange currencies",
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
      if (fee.side && !terms[fee.side]) {
        throw new Error(
          "Validation error. A directional fee requires an open exchange side",
        );
      }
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
    const currencies = await Promise.all(
      [...new Set([baseCurrencyId, quoteCurrencyId])].map((id) =>
        this.billing.currency.findById({ id }),
      ),
    );
    if (currencies.some((currency) => !currency)) {
      throw new Error("Not Found error. Currency not found");
    }
    const validUntil = terms.validUntil
      ? new Date(terms.validUntil)
      : undefined;
    if (validUntil && validUntil <= new Date()) {
      throw new Error("Validation error. Offer expiry must be in the future");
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
      const lastPublication = await this.versions({
        storeId: offer.storeId,
        offerId: offer.id,
        limit: 1,
      });
      const startsAt = new Date(
        Math.max(Date.now(), (lastPublication[0]?.startsAt.getTime() ?? 0) + 1),
      );
      const price = {
        sku: current.sku,
        bid: bid?.toFixed(),
        ask: ask?.toFixed(),
        fees: terms.fees,
        quoteSeconds: terms.quoteSeconds,
        validUntil: validUntil?.toISOString(),
      };
      const currencies = [
        {
          billingModuleCurrencyId: baseCurrencyId,
          variant: "bank-base-currency",
        },
      ];
      if (baseCurrencyId !== quoteCurrencyId) {
        currencies.push({
          billingModuleCurrencyId: quoteCurrencyId,
          variant: "bank-quote-currency",
        });
      }
      const id = await this.offers.repository.appendBankPrice({
        offerId: current.id,
        startsAt,
        currencies,
        price,
      });
      await this.offers.update({ id: offer.id, data: {} });
      return {
        ...price,
        id,
        offerId: current.id,
        storeId: current.storeId,
        startsAt,
        endsAt: null,
        baseCurrencyId,
        quoteCurrencyId,
        validUntil: validUntil ?? null,
        bid: price.bid ?? null,
        ask: price.ask ?? null,
      };
    });
  }
  protected async versions(filter: {
    storeId?: string;
    offerId?: string;
    at?: Date;
    from?: Date;
    to?: Date;
    limit?: number;
    currentSkuOnly?: boolean;
  }) {
    const rows = await this.offers.repository.selectBankPrices(filter);
    return rows.flatMap(
      ({
        id,
        offerId,
        storeId,
        price,
        startsAt,
        endsAt,
        validUntil,
        baseCurrencyId,
        quoteCurrencyId,
      }) =>
        price && startsAt
          ? [
              {
                id,
                offerId,
                storeId,
                startsAt,
                endsAt,
                validUntil,
                baseCurrencyId,
                quoteCurrencyId,
                sku: price.sku,
                fees: price.fees,
                quoteSeconds: price.quoteSeconds,
                bid: price.bid ?? null,
                ask: price.ask ?? null,
              },
            ]
          : [],
    );
  }

  async servicingStoreIds(storeId?: string) {
    const versions = await this.versions({
      storeId,
      at: new Date(),
      currentSkuOnly: true,
    });
    const available = versions.filter(
      (version) =>
        version.baseCurrencyId === version.quoteCurrencyId ||
        version.bid ||
        version.ask,
    );
    return [...new Set(available.map((version) => version.storeId))].sort();
  }

  forStore(storeId: string, offerId?: string) {
    return this.versions({
      storeId,
      offerId,
      at: new Date(),
      currentSkuOnly: true,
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
    return this.versions({ ...range, limit: range.limit ?? 1000 });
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
      v.baseCurrencyId !== v.quoteCurrencyId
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
  private fundingScopes(storeId: string, currencyId: string) {
    const roles = ["revenue", "work-funding"] as const;
    return roles.map((role) => ({ storeId, currencyId, role }));
  }

  private async verifyFundingRecipient(
    storeId: string,
    walletId: string,
    currencyId: string,
  ) {
    const assignments = await Promise.all(
      this.fundingScopes(storeId, currencyId).map((scope) =>
        this.assignments.current({ ...scope, walletId }),
      ),
    );
    const assignment = assignments
      .flat()
      .find((row) => row.startsAt <= new Date());
    if (!assignment) {
      throw new Error(
        "Conflict error. The recipient is not an active Store settlement wallet in this currency",
      );
    }
    return assignment.id;
  }

  async quote(
    input: IBankQuoteRequest,
    fixPrincipal = false,
    source?: Pick<
      IBankQuote,
      "sourceAssignmentId" | "sourceStoreId" | "targetAssignmentId"
    >,
  ): Promise<IBankQuote> {
    const request = z
      .object({
        payoutStoreId: z.uuid().optional(),
        fundingStoreId: z.uuid().optional(),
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
      (request.storeId && request.storeId !== bank.storeId)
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
        (row) => row.role === "revenue" || row.role === "bank-settlement",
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
    let fundingAssignmentId: string | undefined;
    if (request.fundingStoreId) {
      if (!transfer || request.payoutStoreId) {
        throw new Error(
          "Validation error. Store funding requires a transfer to the Store",
        );
      }
      fundingAssignmentId = await this.verifyFundingRecipient(
        request.fundingStoreId,
        request.recipientWalletId,
        request.targetCurrencyId,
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
        ? v.baseCurrencyId === v.quoteCurrencyId && v.baseCurrencyId === from.id
        : v.baseCurrencyId !== v.quoteCurrencyId &&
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
        id: BankPricing.chargeLabel(charges.length),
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
      ...source,
      fundingAssignmentId,
      ...amounts,
      charges,
      id: randomUUID(),
      storeId: bank.storeId,
      offerId: v.offerId,
      sku: v.sku,
      productId: offer.productId,
      versionId: v.id,
      side,
      rate,
      sourcePrecision,
      targetPrecision,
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
    const orders = await this.offers.module.orderService();
    await orders.repository.insertBankQuote(terms);
    return terms;
  }
  chargeForLabel(
    charges: IBankCharge[],
    label: string,
    originalCharges: IWalletCharge[],
  ) {
    const accepted = charges.find((charge) => charge.id === label);
    if (accepted) {
      return accepted;
    }
    const originalIndex = originalCharges.findIndex(
      (charge) => charge.id === label,
    );
    return charges[originalIndex];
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
    const assignments = await this.assignments.withCurrencies(await read());
    const scopes = assignments.map((assignment) =>
      this.assignments.scope({ ...assignment, role: assignment.variant }),
    );
    if (quote.fundingStoreId) {
      scopes.push(
        ...this.fundingScopes(quote.fundingStoreId, quote.targetCurrencyId),
      );
    }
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
      if (quote.fundingStoreId) {
        const currentId = await this.verifyFundingRecipient(
          quote.fundingStoreId,
          quote.recipientWalletId,
          quote.targetCurrencyId,
        );
        if (currentId !== quote.fundingAssignmentId) {
          throw new Error("Conflict error. Funding assignment changed");
        }
      }
      const source = active.get(quote.exchangeSourceAssignmentId!);
      const target = active.get(quote.exchangeTargetAssignmentId!);
      const recipientWalletId = source?.walletId ?? quote.recipientWalletId;
      const movements: IWalletPosting["movements"] = [
        {
          fromWalletId: quote.senderWalletId,
          toWalletId: recipientWalletId,
          currencyId: quote.currencyId,
          amount: quote.sourceAmount,
        },
      ];
      if (target) {
        movements.push({
          fromWalletId: target.walletId,
          toWalletId: quote.recipientWalletId,
          currencyId: quote.targetCurrencyId,
          amount: quote.targetAmount,
        });
      }
      const charges = quote.charges.map(
        ({ currencyId, amount, payerWalletId, recipientWalletId }, index) => ({
          id: BankPricing.chargeLabel(index),
          currencyId,
          amount,
          payerWalletId,
          recipientWalletId,
        }),
      );
      for (const charge of charges) {
        if (charge.payerWalletId !== charge.recipientWalletId) {
          movements.push({
            fromWalletId: charge.payerWalletId,
            toWalletId: charge.recipientWalletId,
            currencyId: charge.currencyId,
            amount: charge.amount,
            chargeId: charge.id,
          });
        }
      }
      return run({
        operationType:
          quote.purpose === "payout" ? "payout" : quote.operationType,
        operationKey,
        purpose: quote.purpose,
        senderWalletId: quote.senderWalletId,
        recipientWalletId,
        currencyId: quote.currencyId,
        amount: quote.sourceAmount,
        movements,
        charges,
      });
    });
  }
  async acceptedForReceipts(
    receiptIds: string[],
  ): Promise<Map<string, IBankQuote>> {
    const accepted =
      await this.offers.module.ordersToBillingModuleTransactions.repository.acceptedBankQuotes(
        receiptIds,
      );
    return new Map(accepted.map((row) => [row.receiptId, row.terms]));
  }

  async confirm(
    input: { senderWalletId: string; quoteId: string; operationKey: string },
    callbacks: IBankConfirmCallbacks = {},
  ) {
    return this.offers.repository.atomic(async () => {
      const orders = await this.offers.module.orderService();
      const accepted = await orders.repository.lockBankQuote(
        input.quoteId,
        input.senderWalletId,
      );
      if (!accepted) {
        throw new Error("Not Found error. Quote not found");
      }
      const q = accepted.terms;
      await callbacks.authorize?.(q);
      if (accepted.receiptId) {
        const receipt = await this.billing.transaction.findByIdReceipt({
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
        const [original] =
          await this.offers.module.ordersToBillingModuleTransactions.repository.acceptedBankQuotes(
            [receipt.id],
          );
        return { receipt, orderId: original?.orderId ?? null, quote: q };
      }

      const ledger = this.billing.transaction;
      const operationType = q.purpose === "payout" ? "payout" : q.operationType;
      await ledger.repository.lockOperation(
        input.senderWalletId,
        operationType,
        input.operationKey,
      );
      const prior = await ledger.walletOperationByKey(
        input.senderWalletId,
        operationType,
        input.operationKey,
      );
      if (prior) {
        const [confirmed] =
          await this.offers.module.ordersToBillingModuleTransactions.repository.acceptedBankQuotes(
            [prior.id],
          );
        const original = confirmed?.terms;
        const fields = [
          "storeId",
          "offerId",
          "versionId",
          "senderWalletId",
          "recipientWalletId",
          "currencyId",
          "targetCurrencyId",
          "mode",
          "quantity",
          "purpose",
          "payoutStoreId",
          "payoutAssignmentId",
          "fundingStoreId",
          "sourceAssignmentId",
          "sourceStoreId",
          "targetAssignmentId",
          "fundingAssignmentId",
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
          JSON.stringify(fees(original)) !== JSON.stringify(fees(q))
        ) {
          throw new Error(
            "Conflict error. Wallet operation key identifies different terms",
          );
        }
        await orders.repository.acceptBankQuote(q.id, prior.id, true);
        return { receipt: prior, orderId: confirmed.orderId, quote: q };
      }

      return this.lockedPosting(q, input.operationKey, async (posting) => {
        await callbacks.beforePosting?.(q);
        let orderId: string | undefined;
        if (q.operationType === "exchange") {
          orderId = q.id;
          await orders.promoteBankExchange(orderId);
          const orderLines = await this.offers.module.orderLines();
          const storeOrders = await this.offers.module.storeOrders();
          await storeOrders.create({ data: { orderId, storeId: q.storeId } });
          await orderLines.createSelection({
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
              variant: "exchange-currency",
              amount: null,
            },
          });
          await callbacks.onExchangeOrder?.(orderId);
        }
        const receipt =
          await this.billing.transaction.postWalletOperation(posting);
        await callbacks.onPosted?.(receipt.id);
        await orders.repository.acceptBankQuote(q.id, receipt.id);
        return { receipt, orderId: orderId ?? null, quote: q };
      });
    });
  }
}

import Decimal from "decimal.js";
import { BankPricing } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/startup/bank/pricing";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import type {
  IBankCharge,
  IBankQuote,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IWalletPurchaseTerms } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import type { Repository } from "../../repository";

const Money = Decimal.clone({ precision: 100 });
type CheckoutFacts = Awaited<ReturnType<Repository["walletCheckoutFacts"]>>;
type CheckoutRow = Awaited<ReturnType<Repository["walletCheckouts"]>>[number];

export class WalletCheckoutTerms {
  constructor(private readonly repository: Repository) {}

  async bind(quote: IWalletPurchaseQuote) {
    return this.repository.inTransaction(async () => {
      const bank = quote.bank;
      const servicing = quote.servicing;
      if (!servicing)
        throw new Error(
          "Conflict error. Wallet checkout requires banking assignments",
        );
      const [providers, work, tariff] = await Promise.all([
        this.repository.walletProviderOffers(
          quote.lines
            .filter((l) => l.storeId !== l.providerStoreId)
            .map((l) => l.offerId),
        ),
        quote.work
          ? this.repository.workForWalletCheckout(quote.orderId)
          : undefined,
        bank
          ? this.repository.checkoutTariff(bank.offerId, bank.versionId)
          : undefined,
      ]);
      const terms: IWalletPurchaseTerms = {
        storeTitle: quote.storeTitle,
        offerVersion: quote.offerVersion,
        expiresAt: quote.expiresAt,
        ...(quote.destination && { destination: quote.destination }),
        lines: [],
      };
      const lines = quote.lines.map(
        ({
          lineId,
          offerId,
          productId,
          storeId,
          providerStoreId,
          ...pricing
        }) => {
          if (!lineId)
            throw new Error(
              "Conflict error. A wallet purchase needs its order line",
            );
          let providerOfferId: string | undefined;
          if (providerStoreId !== storeId) {
            providerOfferId = providers.find(
              (p) =>
                p.offerId === offerId &&
                p.provider.productId === productId &&
                p.provider.storeId === providerStoreId,
            )?.provider.id;
            if (!providerOfferId)
              throw new Error(
                "Conflict error. The accepted service provider changed",
              );
          }
          terms.lines.push(pricing);
          return { lineId, offerId, providerOfferId };
        },
      );
      if (quote.work) {
        if (
          !work ||
          work.customerId !== quote.work.customerId ||
          work.taskId !== quote.work.taskId
        )
          throw new Error("Conflict error. The accepted order work changed");
        const version = quote.work.fileId
          ? work.files.findIndex((f) => f.id === quote.work!.fileId) + 1
          : null;
        if (version === 0)
          throw new Error(
            "Conflict error. The selected result is missing from this order",
          );
        terms.workResultVersion = version;
      }
      const assignments: {
        assignmentId: string;
        variant: string;
        orderIndex: number;
      }[] = [
        { variant: "revenue", assignmentId: quote.assignmentId, orderIndex: 0 },
        {
          variant: "payer-servicing",
          assignmentId: servicing.senderAssignmentId,
          orderIndex: 0,
        },
        {
          variant: "recipient-servicing",
          assignmentId: servicing.recipientAssignmentId,
          orderIndex: 0,
        },
      ];
      if (quote.payerAssignmentId) {
        assignments.push({
          variant: "payer-settlement",
          assignmentId: quote.payerAssignmentId,
          orderIndex: 0,
        });
      }
      if (bank) {
        if (!tariff?.price)
          throw new Error(
            "Conflict error. The published bank tariff is unavailable",
          );
        const prices = tariff.price.fees;
        let previousIndex = -1;
        const fees = bank.charges.map((charge, orderIndex) => {
          const tariffIndex = prices.findIndex(
            (price, i) =>
              i > previousIndex &&
              !price.side &&
              price.kind === charge.kind &&
              price.payer === charge.payer &&
              price.basis === charge.basis &&
              price.value === charge.value &&
              price.refundable === charge.refundable &&
              (price.offerId ?? bank.offerId) === charge.offerId &&
              (price.recipientStoreId ?? bank.storeId) ===
                charge.recipientStoreId,
          );
          if (tariffIndex < 0)
            throw new Error(
              "Conflict error. The fee does not belong to the accepted bank tariff",
            );
          previousIndex = tariffIndex;
          assignments.push({
            assignmentId: charge.recipientAssignmentId,
            variant: "fee-recipient",
            orderIndex,
          });
          const lineIndex = charge.orderLineId
            ? lines.findIndex((l) => l.lineId === charge.orderLineId)
            : undefined;
          if (lineIndex === -1)
            throw new Error(
              "Conflict error. The fee does not belong to an accepted order line",
            );
          return {
            tariffIndex,
            lineIndex,
            amount: charge.amount,
            formula: charge.formula,
          };
        });
        terms.bank = {
          expiresAt: bank.expiresAt,
          precision: bank.sourcePrecision,
          ...(!new Money(bank.sourceAmount).eq(quote.amount) && {
            principal: bank.sourceAmount,
          }),
          fees,
        };
      }
      await this.repository.bindWalletCheckout({
        orderId: quote.orderId,
        paymentIntentId: quote.id,
        terms,
        lines,
        assignments,
        tariff: tariff?.id,
      });
    });
  }

  async read(filter: { receiptIds: string[] } | { orderIds: string[] }) {
    const rows = await this.repository.walletCheckouts(filter);
    if (!rows.length) return [];
    const facts = await this.repository.walletCheckoutFacts(
      rows.map((row) => row.linkId),
    );
    return rows.map((row) => ({
      status: row.status,
      invoiceId: row.invoiceId,
      receiptId: row.receiptId,
      terms: this.restore(row, facts),
    }));
  }

  private restore(
    row: CheckoutRow,
    facts: CheckoutFacts,
  ): IWalletPurchaseQuote {
    const { id, orderId, linkId, amount, currencyId, terms } = row;
    if (!terms || !currencyId)
      throw new Error(
        "Conflict error. The prepared wallet payment is incomplete",
      );
    const assignments = facts.assignments.filter(
      (a) => a.link.orderPaymentAllocationId === linkId,
    );
    const assigned = (variant: string, index = 0) => {
      const matches = assignments.filter(
        (a) => a.link.variant === variant && a.link.orderIndex === index,
      );
      if (matches.length !== 1)
        throw new Error(
          "Conflict error. The accepted wallet assignment is missing or ambiguous",
        );
      return matches[0];
    };
    const revenue = assigned("revenue").assignment;
    const source = assignments.some(
      (row) => row.link.variant === "payer-settlement",
    )
      ? assigned("payer-settlement").assignment
      : undefined;
    const sender = assigned("payer-servicing").assignment;
    if (source && source.walletId !== sender.walletId) {
      throw new Error("Conflict error. The payer assignment changed");
    }
    const recipient = assigned("recipient-servicing").assignment;
    const lineLinks = facts.lines.filter(
      (l) => l.orderPaymentAllocationId === linkId,
    );
    const offerLinks = facts.offers.filter(
      (l) => l.link.orderPaymentAllocationId === linkId,
    );
    const lines = terms.lines.map((pricing, index) => {
      const line = lineLinks.find((l) => l.orderIndex === index);
      const offer = offerLinks.find(
        (l) => l.link.orderIndex === index && l.link.variant === "wallet-offer",
      )?.offer;
      const provider = offerLinks.find(
        (l) =>
          l.link.orderIndex === index && l.link.variant === "wallet-provider",
      )?.offer;
      if (!line || !offer)
        throw new Error(
          "Conflict error. The accepted purchase line is missing",
        );
      return {
        ...pricing,
        lineId: line.orderLineId,
        offerId: offer.id,
        productId: offer.productId,
        storeId: offer.storeId,
        providerStoreId: provider?.storeId ?? offer.storeId,
      };
    });
    let bank: IBankQuote | undefined;
    if (terms.bank) {
      const pricing = terms.bank;
      const tariff = facts.tariffs.find(
        (t) => t.link.orderPaymentAllocationId === linkId,
      );
      if (!tariff?.price || !tariff.publishedAt)
        throw new Error("Conflict error. The accepted bank tariff is missing");
      const principal = pricing.principal ?? amount;
      let debit = new Money(principal);
      let credit = new Money(principal);
      const charges = pricing.fees.map((fee, index): IBankCharge => {
        const entry = tariff.price!.fees[fee.tariffIndex];
        if (!entry)
          throw new Error("Conflict error. The accepted bank fee is missing");
        const payee = assigned("fee-recipient", index);
        const payer = entry.payer === "sender" ? sender : recipient;
        if (entry.payer === "sender") debit = debit.plus(fee.amount);
        else credit = credit.minus(fee.amount);
        return {
          ...entry,
          id: BankPricing.chargeLabel(index),
          offerId: entry.offerId ?? tariff.offer.id,
          recipientStoreId: payee.assignment.storeId,
          ...(fee.lineIndex !== undefined && {
            orderLineId: lines[fee.lineIndex].lineId,
          }),
          payerWalletId: payer.walletId,
          recipientWalletId: payee.assignment.walletId,
          recipientAssignmentId: payee.assignment.id,
          amount: fee.amount,
          formula: fee.formula,
          quantity: principal,
          currencyId,
        };
      });
      bank = {
        id,
        offerId: tariff.offer.id,
        productId: tariff.offer.productId,
        storeId: tariff.offer.storeId,
        versionId: tariff.versionId,
        sku: tariff.price.sku,
        side: "transfer",
        mode: "debit",
        operationType: "transfer",
        purpose: "purchase",
        rate: "1",
        senderWalletId: sender.walletId,
        recipientWalletId: recipient.walletId,
        senderAssignmentId: sender.id,
        recipientAssignmentId: recipient.id,
        currencyId,
        targetCurrencyId: currencyId,
        quantity: principal,
        sourceAmount: principal,
        targetAmount: principal,
        sourcePrecision: pricing.precision,
        targetPrecision: pricing.precision,
        debit: debit.toFixed(),
        credit: credit.toFixed(),
        charges,
        publishedAt: tariff.publishedAt.toISOString(),
        expiresAt: pricing.expiresAt,
      };
    }
    let work: IWalletPurchaseQuote["work"] = null;
    if (terms.workResultVersion !== undefined) {
      const source = row.work;
      const file =
        terms.workResultVersion && source?.files[terms.workResultVersion - 1];
      if (!source || (terms.workResultVersion && !file))
        throw new Error("Conflict error. The accepted work version is missing");
      work = {
        orderId,
        storeId: revenue.storeId,
        customerId: source.customerId,
        taskId: source.taskId,
        fileId: file ? file.id : null,
        currencyId,
        price: amount,
      };
    }
    return {
      id,
      orderId,
      storeId: revenue.storeId,
      storeTitle: terms.storeTitle,
      payerWalletId: sender.walletId,
      payerAssignmentId: source?.id,
      payerStoreId: source?.storeId,
      recipientWalletId: revenue.walletId,
      assignmentId: revenue.id,
      servicing: {
        storeId: sender.storeId,
        senderAssignmentId: sender.id,
        recipientAssignmentId: recipient.id,
      },
      amount,
      currencyId,
      ...(row.interval && { interval: row.interval }),
      ...(terms.destination && { destination: terms.destination }),
      debit: bank?.debit ?? amount,
      credit: bank?.credit ?? amount,
      charges: bank?.charges ?? [],
      offerVersion: terms.offerVersion,
      expiresAt: terms.expiresAt,
      lines,
      work,
      ...(bank && { bank }),
    };
  }
}

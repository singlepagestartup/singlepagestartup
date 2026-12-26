import "reflect-metadata";
import Decimal from "decimal.js";
import { z } from "zod";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type { ITransactionReceipt as IReceipt } from "@sps/billing/models/transaction/sdk/model";
import {
  Table,
  bankQuoteConfirmationVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { createService as createLineTransactions } from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import { Repository } from "../../repository";
const Money = Decimal.clone({ precision: 100 });
const allocationInput = z.strictObject({
  orderId: z.uuid(),
  orderLineId: z.uuid().optional(),
  transactionId: z.uuid(),
  purpose: z.enum(["purchase", "work-expense", "payout"]),
  currencyId: z.uuid(),
  amount: z.string().regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/),
});
export type IAllocation = z.infer<typeof allocationInput>;

export interface IAllocatedAmount {
  id: string;
  orderId: string;
  orderLineId: string | null;
  transactionId: string;
  variant: string;
  currencyId: string;
  amount: string;
  chargeId?: string;
}

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  hasOrderTransactions(orderId: string) {
    return this.repository.hasOrderTransactions(orderId);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.variant === bankQuoteConfirmationVariant) {
      throw new Error(
        "Conflict error. A confirmed bank quote belongs to the payment history",
      );
    }
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
  async findAllocations(input: {
    orderId?: string;
    receiptIds?: string[];
    variants?: string[];
  }) {
    const links = await this.repository.allocationRecords({
      ...input,
      variants: input.variants ?? [
        "purchase",
        "work-expense",
        "payout",
        "refund",
        bankQuoteConfirmationVariant,
      ],
    });
    if (!links.length) {
      return [];
    }
    const ids = [...new Set(links.map((link) => link.transactionId))];
    const receipts = await this.modules.billing.transaction.findReceipt({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    const byId = new Map(receipts.map((receipt) => [receipt.id, receipt]));
    const exchangeIds = [
      ...new Set(
        links
          .filter(
            (link) =>
              link.variant === bankQuoteConfirmationVariant &&
              byId.get(link.transactionId)?.operationType === "exchange",
          )
          .map((link) => link.transactionId),
      ),
    ];
    const exchanges = exchangeIds.length
      ? await this.repository.acceptedBankQuotes(exchangeIds)
      : [];
    const exchangeByOrder = new Map(
      exchanges.map(({ terms }) => [terms.id, terms]),
    );
    const output: IAllocatedAmount[] = [];
    const seenLinks = new Set<string>();
    for (const link of links) {
      if (seenLinks.has(link.id)) {
        throw new Error(
          "Conflict error. The allocation has multiple origins or order lines",
        );
      }
      seenLinks.add(link.id);
      const row = byId.get(link.transactionId);
      if (!row) {
        throw new Error("Conflict error. Payment allocation has no receipt");
      }
      const base = {
        id: link.id,
        orderId: link.orderId,
        transactionId: link.parentId ?? row.id,
        orderLineId: link.orderLineId,
      };
      if (link.variant === bankQuoteConfirmationVariant) {
        const posting = row.walletPosting;
        if (!posting || row.operationType !== "exchange") continue;
        const accepted = exchangeByOrder.get(link.orderId);
        if (!accepted) continue;
        const source = posting.totals.find(
          (t) =>
            t.walletId === accepted.senderWalletId &&
            t.currencyId === row.currencyId,
        );
        const target = posting.totals.find(
          (t) =>
            t.walletId === accepted.recipientWalletId &&
            t.currencyId === accepted.targetCurrencyId,
        );
        if (!source || !target)
          throw new Error(
            "Conflict error. Exchange totals missing from receipt",
          );
        output.push(
          {
            ...base,
            id: link.id + ":debit",
            variant: "exchange-debit",
            currencyId: source.currencyId,
            amount: new Money(source.net).negated().toFixed(),
          },
          {
            ...base,
            id: link.id + ":credit",
            variant: "exchange-credit",
            currencyId: target.currencyId,
            amount: new Money(target.net).toFixed(),
          },
        );
      } else {
        const amount =
          row.kind === "reserve" &&
          row.state === "settled" &&
          link.variant === "work-expense"
            ? row.settlement?.workAmount
            : row.amount;
        if (!amount)
          throw new Error(
            "Conflict error. The work reservation has no settlement",
          );
        output.push({
          ...base,
          variant: link.variant,
          currencyId: row.currencyId,
          amount,
        });
      }
    }
    return output;
  }
  async refundOrigins(receiptIds: string[]) {
    const result = new Map<string, string>();
    if (!receiptIds.length) return result;
    const sources = await this.modules.billing.transactionsToTransactions.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "refund" },
            {
              column: "sourceTransactionId",
              method: "inArray",
              value: receiptIds,
            },
          ],
        },
      },
    });
    for (const row of sources)
      result.set(row.sourceTransactionId, row.targetTransactionId);
    return result;
  }

  protected async capacity(row: IReceipt, entry: IAllocation): Promise<string> {
    const settlement =
      row.kind === "transfer" &&
      ["agent-work", "customer-work-payment", "agent-work-payout"].includes(
        row.purpose,
      )
        ? await this.repository.settlementSource(row.id)
        : undefined;
    if (
      settlement &&
      row.kind === "transfer" &&
      row.state === "posted" &&
      ((row.purpose === "customer-work-payment" &&
        entry.purpose === "purchase") ||
        (row.purpose === "agent-work-payout" &&
          entry.purpose === "work-expense"))
    ) {
      const reserved = await this.modules.billing.transaction.findByIdReceipt({
        id: settlement.reservationId,
      });
      if (
        entry.purpose === "purchase" &&
        reserved?.kind === "reserve" &&
        reserved.purpose === "customer-work-hold" &&
        reserved.currencyId === row.currencyId &&
        (reserved.state === "held" || reserved.state === "settled")
      ) {
        const funding = await this.repository.allocationRecords({
          receiptIds: [reserved.id],
          variants: ["work-funding"],
        });
        if (funding.length === 1 && funding[0].orderId === entry.orderId) {
          return row.amount;
        }
        throw new Error(
          "Conflict error. The customer work hold belongs to a different order",
        );
      }
      if (
        reserved?.kind !== "reserve" ||
        reserved.state !== "settled" ||
        reserved.currencyId !== row.currencyId ||
        !reserved.settlement
      ) {
        throw new Error(
          "Conflict error. Agent payment requires a settled work reservation",
        );
      }
      const directPurpose =
        entry.purpose === "purchase" ? "customer-work-hold" : "agent-work";
      if (
        !settlement.providerWalletId &&
        (reserved.purpose !== directPurpose ||
          !new Money(reserved.settlement.workAmount).eq(row.amount))
      ) {
        throw new Error("Conflict error. Allocation differs from settled work");
      }
      return row.amount;
    }
    if (entry.purpose === "work-expense") {
      if (
        row.purpose === "agent-work" &&
        row.kind === "reserve" &&
        row.state === "settled" &&
        row.settlement
      ) {
        return row.settlement.workAmount;
      }
      if (
        row.purpose === "agent-work" &&
        row.kind === "transfer" &&
        row.state === "posted" &&
        !settlement
      ) {
        return row.amount;
      }
      throw new Error(
        "Validation error. Allocate the settled work reservation or a posted work expense",
      );
    }
    const posting = row.walletPosting;
    if (!posting || row.kind !== "transfer" || row.state !== "posted") {
      throw new Error("Conflict error. Allocate a posted receipt");
    }
    if (entry.purpose === "payout" && posting.operationType === "payout") {
      const [bank] = await this.repository.acceptedBankQuotes([row.id]);
      if (bank?.terms.payoutStoreId && bank.terms.payoutAssignmentId) {
        return row.amount;
      }
    }
    throw new Error(
      "Validation error. Allocation purpose does not match the receipt",
    );
  }
  async allocate(input: IAllocation) {
    const entry = allocationInput.parse(input);
    return this.repository.withReceipt(entry.transactionId, async () => {
      const [row, currency] = await Promise.all([
        this.modules.billing.transaction.findByIdReceipt({
          id: entry.transactionId,
        }),
        this.modules.billing.currency.findById({ id: entry.currencyId }),
      ]);
      if (!row || !currency) {
        throw new Error("Not Found error. Receipt or currency not found");
      }
      if (row.kind === "allocation") {
        throw new Error("Validation error. Select the original posted receipt");
      }
      if (entry.orderLineId) {
        const orderId = await this.repository.lineOrderId(entry.orderLineId);
        if (orderId !== entry.orderId) {
          throw new Error(
            "Validation error. Order line does not belong to this order",
          );
        }
      }
      const amount = new Money(entry.amount);
      const precision =
        row.walletPosting?.currencyPrecisions[entry.currencyId] ??
        row.fundingPrecision ??
        currencyPrecision(currency);
      if (amount.lte(0) || amount.dp() > precision) {
        throw new Error("Validation error. Invalid allocation amount");
      }
      if (row.currencyId !== entry.currencyId) {
        throw new Error(
          "Validation error. Allocation currency differs from the receipt",
        );
      }
      const rows = await this.findAllocations({
        receiptIds: [row.id],
        variants: ["purchase", "work-expense", "payout"],
      });
      const previous = rows.find(
        (a) =>
          a.orderId === entry.orderId &&
          a.variant === entry.purpose &&
          a.orderLineId === (entry.orderLineId ?? null),
      );
      if (previous) {
        if (!amount.eq(previous.amount))
          throw new Error(
            "Conflict error. An allocation for this order line already has a different amount",
          );
        const link = await this.findById({ id: previous.id });
        if (!link)
          throw new Error("Conflict error. The allocation no longer exists");
        return link;
      }
      const cap = await this.capacity(row, entry);
      const allocated = rows.reduce(
        (sum, a) => sum.plus(a.amount),
        new Money(0),
      );
      if (allocated.plus(amount).gt(cap))
        throw new Error("Conflict error. Allocations exceed the posted amount");

      let transactionId = row.id;
      if (!amount.eq(cap)) {
        const portion =
          await this.modules.billing.transaction.createFinancialRecord({
            precision,
            data: {
              kind: "allocation",
              state: "posted",
              purpose: "allocation",
              amount: amount.toFixed(),
              currencyId: row.currencyId,
            },
          });
        await this.modules.billing.transactionsToTransactions.create({
          data: {
            variant: "allocation",
            targetTransactionId: row.id,
            sourceTransactionId: portion.id,
          },
        });
        transactionId = portion.id;
      }
      const link = await this.create({
        data: { orderId: entry.orderId, transactionId, variant: entry.purpose },
      });
      if (entry.orderLineId) {
        await createLineTransactions(this.appAssembly).create({
          data: {
            variant: "allocation",
            ordersToProductsId: entry.orderLineId,
            billingModuleTransactionId: transactionId,
          },
        });
      }
      return link;
    });
  }
}

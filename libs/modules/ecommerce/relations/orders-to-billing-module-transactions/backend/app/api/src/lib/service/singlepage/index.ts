import "reflect-metadata";
import Decimal from "decimal.js";
import { z } from "zod";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IReceipt } from "@sps/billing/models/transaction/sdk/model";
import {
  Table,
  purposes,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import { Repository } from "../../repository";
const Money = Decimal.clone({ precision: 100 });
export interface IAllocation {
  orderId: string;
  orderLineId?: string;
  transactionId: string;
  purpose: (typeof purposes)[number];
  currencyId: string;
  amount: string;
  allocationKey: string;
  feeIndex?: number;
  originalAllocationId?: string;
}

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  constructor(@inject(DI.IRepository) readonly repository: Repository) {
    super(repository);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
  receiptCurrencyId(
    receipt: IReceipt,
    allocation: Pick<typeof Table.$inferSelect, "purpose" | "feeIndex">,
  ) {
    const posting = receipt.walletPosting;
    if (allocation.feeIndex !== null) {
      const charge = posting?.charges[allocation.feeIndex];
      if (!charge) {
        throw new Error("Conflict error. Allocated fee missing from receipt");
      }
      return charge.currencyId;
    }
    if (allocation.purpose === "exchange-credit") {
      const counter = posting?.movements.find(
        (movement) =>
          movement.currencyId !== receipt.currencyId && !movement.chargeId,
      );
      if (!counter) {
        throw new Error("Conflict error. Exchange credit missing from receipt");
      }
      return counter.currencyId;
    }
    return receipt.currencyId;
  }

  async refundOrigins(receiptIds: string[]): Promise<Map<string, string>> {
    if (!receiptIds.length) {
      return new Map();
    }
    const refunds = await this.find({
      params: {
        filters: {
          and: [
            { column: "transactionId", method: "inArray", value: receiptIds },
            { column: "purpose", method: "eq", value: "refund" },
          ],
        },
      },
    });
    const ids = refunds.flatMap((row) =>
      row.originalAllocationId ? [row.originalAllocationId] : [],
    );
    if (!ids.length) {
      return new Map();
    }
    const originals = await this.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    const receipts = new Map(
      originals.map((row) => [row.id, row.transactionId]),
    );
    const result = new Map<string, string>();
    for (const row of refunds) {
      const original =
        row.originalAllocationId && receipts.get(row.originalAllocationId);
      if (original) {
        result.set(row.transactionId, original);
      }
    }
    return result;
  }

  protected async capacity(row: IReceipt, entry: IAllocation): Promise<string> {
    const fee =
      entry.purpose === "fee-refund" || entry.purpose === "service-fee";
    const refund = entry.purpose === "fee-refund" || entry.purpose === "refund";
    if (
      fee !== (entry.feeIndex !== undefined) ||
      refund !== Boolean(entry.originalAllocationId)
    ) {
      throw new Error("Validation error. Invalid fee or refund allocation");
    }
    const currencyId = this.receiptCurrencyId(row, {
      ...entry,
      feeIndex: entry.feeIndex ?? null,
    });
    if (currencyId !== entry.currencyId) {
      throw new Error(
        "Validation error. Allocation currency differs from the receipt",
      );
    }
    if (
      row.reservationId &&
      row.kind === "transfer" &&
      row.state === "posted" &&
      ((row.purpose === "customer-work-payment" &&
        entry.purpose === "purchase") ||
        (row.purpose === "agent-work-payout" &&
          entry.purpose === "work-expense"))
    ) {
      const reserved = await this.modules.billing.transaction.findById({
        id: row.reservationId,
      });
      if (
        reserved?.kind !== "reserve" ||
        reserved.state !== "settled" ||
        !reserved.providerWalletId ||
        reserved.currencyId !== row.currencyId ||
        !reserved.settlement
      ) {
        throw new Error(
          "Conflict error. Agent payment requires a settled work reservation",
        );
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
        !row.reservationId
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
    if (refund && posting.operationType === "refund") {
      const original = await this.findById({ id: entry.originalAllocationId! });
      if (
        !original ||
        original.orderId !== entry.orderId ||
        original.purpose !== (fee ? "service-fee" : "purchase")
      ) {
        throw new Error(
          "Validation error. Select the original allocation for this order",
        );
      }
      return fee ? posting.charges[entry.feeIndex!].amount : row.amount;
    }
    const { createService } =
      await import("@sps/ecommerce/models/order/backend/app/api/src/lib/bootstrap");
    const order = createService(this.appAssembly);
    if (
      posting.operationType === "checkout" &&
      (entry.purpose === "purchase" || entry.purpose === "service-fee")
    ) {
      const accepted = await order.walletSettlement.acceptedForReceipts([
        row.id,
      ]);
      const checkout = accepted.get(row.id);
      if (checkout?.orderId !== entry.orderId) {
        throw new Error(
          "Validation error. Receipt was posted for another order",
        );
      }
      if (fee) {
        const amount = posting.charges[entry.feeIndex!].amount;
        const commercialFee = checkout.charges[entry.feeIndex!];
        if (
          !commercialFee ||
          commercialFee.currencyId !== entry.currencyId ||
          !new Money(amount).eq(commercialFee.amount)
        ) {
          throw new Error("Conflict error. Posted fee differs from checkout");
        }
        return amount;
      }
      return row.amount;
    }
    const [bank] = await order.repository.acceptedBankQuotes([row.id]);
    if (
      entry.purpose === "payout" &&
      posting.operationType === "payout" &&
      bank?.terms.payoutStoreId &&
      bank.terms.payoutAssignmentId
    ) {
      return row.amount;
    }
    if (
      posting.operationType === "exchange" &&
      bank?.orderId === entry.orderId
    ) {
      if (entry.purpose === "exchange-debit") {
        return bank.terms.debit;
      }
      if (entry.purpose === "exchange-credit") {
        return bank.terms.credit;
      }
    }
    throw new Error(
      "Validation error. Allocation purpose does not match the receipt",
    );
  }
  async allocate(input: IAllocation) {
    const entry = z
      .object({
        orderId: z.uuid(),
        orderLineId: z.uuid().optional(),
        transactionId: z.uuid(),
        purpose: z.enum(purposes),
        currencyId: z.uuid(),
        amount: z.string().regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/),
        allocationKey: z.string().min(1).max(180),
        feeIndex: z.number().int().nonnegative().optional(),
        originalAllocationId: z.uuid().optional(),
      })
      .strict()
      .parse(input);
    return this.repository.withReceipt(entry.transactionId, async () => {
      const [row, currency] = await Promise.all([
        this.modules.billing.transaction.findById({ id: entry.transactionId }),
        this.modules.billing.currency.findById({ id: entry.currencyId }),
      ]);
      if (!row || !currency) {
        throw new Error("Not Found error. Receipt or currency not found");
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
      const rows = await this.find({
        params: {
          filters: {
            and: [{ column: "transactionId", method: "eq", value: row.id }],
          },
        },
      });
      const previous = rows.find(
        (a) => a.allocationKey === entry.allocationKey,
      );
      if (previous) {
        if (
          previous.orderId !== entry.orderId ||
          this.receiptCurrencyId(row, previous) !== entry.currencyId ||
          previous.purpose !== entry.purpose ||
          !amount.eq(previous.amount) ||
          previous.orderLineId !== (entry.orderLineId ?? null) ||
          previous.feeIndex !== (entry.feeIndex ?? null) ||
          previous.originalAllocationId !== (entry.originalAllocationId ?? null)
        ) {
          throw new Error("Conflict error. Allocation key has different terms");
        }
        return previous;
      }
      const cap = await this.capacity(row, entry);
      const allocated = rows
        .filter(
          (a) =>
            a.feeIndex === (entry.feeIndex ?? null) &&
            this.receiptCurrencyId(row, a) === entry.currencyId,
        )
        .reduce((sum, a) => sum.plus(a.amount), new Money(0));
      if (allocated.plus(amount).gt(cap)) {
        throw new Error("Conflict error. Allocations exceed the posted amount");
      }
      const { currencyId, ...allocation } = entry;
      return this.create({ data: allocation });
    });
  }
}

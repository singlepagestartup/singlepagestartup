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
  chargeId?: string;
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
    allocation: Pick<typeof Table.$inferSelect, "purpose" | "chargeId">,
  ) {
    if (allocation.chargeId !== null) {
      const charge = receipt.walletPosting?.charges.find(
        (entry) => entry.id === allocation.chargeId,
      );
      if (!charge) {
        throw new Error(
          "Conflict error. Allocated charge missing from the receipt",
        );
      }
      return charge.currencyId;
    }
    if (allocation.purpose === "exchange-credit") {
      const target = receipt.walletPosting?.acceptedTerms.targetCurrencyId;
      if (typeof target !== "string") {
        throw new Error(
          "Conflict error. Exchange receipt has no target currency",
        );
      }
      return target;
    }
    return receipt.currencyId;
  }
  protected capacity(row: IReceipt, entry: IAllocation) {
    if (
      row.kind === "reserve" &&
      row.state === "settled" &&
      row.purpose === "agent-work" &&
      row.settlement &&
      row.taskId &&
      entry.purpose === "work-expense" &&
      !entry.chargeId &&
      row.currencyId === entry.currencyId
    ) {
      return row.settlement.workAmount;
    }
    if (row.kind !== "transfer" || row.state !== "posted") {
      throw new Error("Conflict error. Allocate a posted receipt");
    }
    const posting = row.walletPosting;
    if (
      entry.purpose === "payout" &&
      (posting?.operationType !== "transfer" ||
        posting.purpose !== "payout" ||
        !posting.acceptedTerms.payoutStoreId ||
        !posting.acceptedTerms.payoutAssignmentId)
    ) {
      throw new Error(
        "Validation error. Select a payout from a Store settlement wallet",
      );
    }
    if (
      posting &&
      ["checkout", "refund", "exchange"].includes(posting.operationType) &&
      posting.acceptedTerms.orderId !== entry.orderId
    ) {
      throw new Error("Validation error. Receipt was posted for another order");
    }
    if (entry.chargeId) {
      const charge = row.walletPosting?.charges.find(
        (c) => c.id === entry.chargeId,
      );
      if (
        !charge ||
        charge.currencyId !== entry.currencyId ||
        !(
          (entry.purpose === "fee-refund" &&
            posting?.operationType === "refund") ||
          (entry.purpose === "service-fee" &&
            posting?.operationType === "checkout")
        )
      ) {
        throw new Error("Validation error. Invalid receipt charge allocation");
      }
      return charge.amount;
    }
    const terms = row.walletPosting?.acceptedTerms;
    if (
      entry.purpose === "exchange-credit" &&
      row.operationType === "exchange" &&
      terms?.targetCurrencyId === entry.currencyId
    ) {
      return String(terms.credit);
    }
    if (
      entry.purpose === "exchange-debit" &&
      row.operationType === "exchange" &&
      row.currencyId === entry.currencyId
    ) {
      return String(terms?.debit);
    }
    if (row.currencyId !== entry.currencyId) {
      throw new Error(
        "Validation error. Allocation currency differs from the receipt",
      );
    }
    if (
      entry.purpose === "work-expense" &&
      (row.purpose !== "agent-work" || !row.taskId)
    ) {
      throw new Error(
        "Validation error. A work expense needs a confirmed task charge",
      );
    }
    if (
      (entry.purpose === "refund") !== (row.operationType === "refund") ||
      row.operationType === "exchange" ||
      [
        "fee-refund",
        "service-fee",
        "exchange-debit",
        "exchange-credit",
      ].includes(entry.purpose)
    ) {
      throw new Error(
        "Validation error. Allocation purpose does not match the receipt",
      );
    }
    if (entry.purpose === "purchase" && row.operationType !== "checkout") {
      throw new Error(
        "Validation error. Only a checkout receipt can pay an order",
      );
    }
    return row.amount;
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
        chargeId: z.string().optional(),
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
      if (
        row.kind === "reserve" &&
        row.workFunding?.orderId &&
        row.workFunding.orderId !== entry.orderId
      ) {
        throw new Error("Conflict error. Work was accepted for another order");
      }
      const precision =
        entry.purpose === "work-expense" && row.kind === "reserve"
          ? (row.workFunding?.precision ?? currencyPrecision(currency))
          : currencyPrecision(currency);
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
          previous.chargeId !== (entry.chargeId ?? null) ||
          previous.originalAllocationId !== (entry.originalAllocationId ?? null)
        ) {
          throw new Error("Conflict error. Allocation key has different terms");
        }
        return previous;
      }
      if (
        entry.purpose === "work-expense" &&
        row.kind === "transfer" &&
        row.reservationId
      ) {
        const parent = await this.modules.billing.transaction.findById({
          id: row.reservationId,
        });
        if (parent?.workFunding) {
          throw new Error(
            "Conflict error. Allocate the settled work reservation once, including its advances",
          );
        }
      }
      const cap = this.capacity(row, entry);
      const allocated = rows
        .filter(
          (a) =>
            a.chargeId === (entry.chargeId ?? null) &&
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

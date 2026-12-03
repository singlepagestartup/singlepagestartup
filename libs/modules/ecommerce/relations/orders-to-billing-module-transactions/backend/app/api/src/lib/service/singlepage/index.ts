import "reflect-metadata";
import Decimal from "decimal.js";
import { z } from "zod";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IReceipt } from "@sps/billing/models/transaction/sdk/model";
import {
  Table,
  allocationVariants,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import { Repository } from "../../repository";
const Money = Decimal.clone({ precision: 100 });
export interface IAllocation {
  orderId: string;
  orderLineId?: string;
  transactionId: string;
  purpose: (typeof allocationVariants)[number];
  currencyId: string;
  amount: string;
  chargeId?: string;
}

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  constructor(@inject(DI.IRepository) readonly repository: Repository) {
    super(repository);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
  async findAllocations(props?: FindServiceProps) {
    const filters = props?.params?.filters;
    const rows = await this.find({
      params: {
        ...props?.params,
        filters: {
          ...filters,
          and: [
            ...(filters?.and ?? []),
            {
              column: "variant",
              method: "inArray",
              value: [...allocationVariants],
            },
          ],
        },
      },
    });
    return rows.filter(
      (row): row is typeof row & { amount: string } => row.amount !== null,
    );
  }

  receiptCurrencyId(
    receipt: IReceipt,
    allocation: Pick<typeof Table.$inferSelect, "variant" | "chargeId">,
  ) {
    const posting = receipt.walletPosting;
    if (allocation.chargeId) {
      const charge = posting?.charges.find(
        (charge) => charge.id === allocation.chargeId,
      );
      if (!charge) {
        throw new Error("Conflict error. Allocated fee missing from receipt");
      }
      return charge.currencyId;
    }
    if (allocation.variant === "exchange-credit") {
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
            { column: "variant", method: "eq", value: "refund" },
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
    const fee = entry.purpose === "service-fee";
    if (fee !== Boolean(entry.chargeId))
      throw new Error(
        "Validation error. A service fee requires its posted charge",
      );
    const charge =
      entry.chargeId &&
      row.walletPosting?.charges.find((c) => c.id === entry.chargeId);
    const currencyId = this.receiptCurrencyId(row, {
      variant: entry.purpose,
      chargeId: entry.chargeId ?? null,
    });
    if (currencyId !== entry.currencyId) {
      throw new Error(
        "Validation error. Allocation currency differs from the receipt",
      );
    }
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
      const reserved = await this.modules.billing.transaction.findById({
        id: settlement.reservationId,
      });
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
        const amount = charge && charge.amount;
        const commercialFee = checkout.charges.find(
          (f) => f.id === entry.chargeId,
        );
        if (
          !amount ||
          !commercialFee ||
          commercialFee.currencyId !== entry.currencyId ||
          commercialFee.orderLineId !== entry.orderLineId ||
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
        purpose: z.enum(allocationVariants).exclude(["refund", "fee-refund"]),
        currencyId: z.uuid(),
        amount: z.string().regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/),
        chargeId: z.string().trim().min(1).max(180).optional(),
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
      const rows = await this.findAllocations({
        params: {
          filters: {
            and: [{ column: "transactionId", method: "eq", value: row.id }],
          },
        },
      });
      const previous = rows.find(
        (a) =>
          a.orderId === entry.orderId &&
          a.variant === entry.purpose &&
          a.orderLineId === (entry.orderLineId ?? null) &&
          a.chargeId === (entry.chargeId ?? null),
      );
      if (previous) {
        if (this.receiptCurrencyId(row, previous) !== entry.currencyId)
          throw new Error(
            "Validation error. Allocation currency differs from the receipt",
          );
        if (!amount.eq(previous.amount))
          throw new Error(
            "Conflict error. An allocation for this order line already has a different amount",
          );
        return previous;
      }
      const cap = await this.capacity(row, entry);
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
      const { currencyId, purpose, ...allocation } = entry;
      return this.create({ data: { ...allocation, variant: purpose } });
    });
  }
}

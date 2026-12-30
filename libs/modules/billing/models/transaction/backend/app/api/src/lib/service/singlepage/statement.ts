import Decimal from "decimal.js";
import type {
  IAllocation,
  IEntryTerms,
  ITransactionRecord,
  ITransactionPage,
  ITransactionPlan,
  ITransactionFact,
} from "@sps/billing/models/transaction/sdk/model";
import type { Service as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/service";
import type { Service as Transactions } from "./index";

const Money = Decimal.clone({ precision: 96 });
type Edges = Awaited<ReturnType<TransactionLinks["entryLinks"]>>;

export class TransactionStatement {
  private readonly records = new Map<string, ITransactionRecord>();
  private readonly parts = new Map<
    string,
    { fact: ITransactionRecord; amount: Decimal }[]
  >();
  private readonly allocations = new Map<
    string,
    ITransactionFact["allocations"]
  >();
  private readonly used = new Map<string, Decimal>();

  constructor(
    records: ITransactionRecord[],
    edges: Edges,
    private readonly links: TransactionLinks,
    private readonly transactions: Transactions,
  ) {
    for (const row of records) this.records.set(row.id, { ...row });
    // A copy does not replace the original plan. A correction or match replaces a fact.
    for (const edge of edges) {
      const source = this.records.get(edge.sourceTransactionId);
      const target = this.records.get(edge.targetTransactionId);
      if (edge.variant !== "origin" || !source || !target) continue;
      source.originId = target.id;
      if (target.state === "recorded") target.replacedById = source.id;
    }
    for (const edge of edges) {
      const fact = this.records.get(edge.sourceTransactionId);
      if (
        edge.variant !== "fulfilment" ||
        !fact ||
        !this.records.has(edge.targetTransactionId)
      )
        continue;
      const amount = new Money(edge.allocatedAmount!);
      const allocations = this.allocations.get(fact.id) ?? [];
      allocations.push({
        planId: edge.targetTransactionId,
        amount: amount.toFixed(),
      });
      this.allocations.set(fact.id, allocations);
      if (fact.replacedById) continue;
      const parts = this.parts.get(edge.targetTransactionId) ?? [];
      parts.push({ fact, amount });
      this.parts.set(edge.targetTransactionId, parts);
      this.used.set(
        fact.id,
        (this.used.get(fact.id) ?? new Money(0)).plus(amount),
      );
    }
  }

  static amount(value: string, digits: number) {
    const amount = new Money(value);
    if (
      !amount.isFinite() ||
      amount.lte(0) ||
      amount.dp() > digits ||
      amount.gte("1e26")
    )
      throw new Error("Validation error. Invalid amount or currency precision");
    return amount;
  }

  require(id: string, kind: "plan" | "recorded" | "posted" | "fact") {
    const row = this.records.get(id);
    const fact = row?.state === "recorded" || row?.state === "posted";
    if (
      !row ||
      (kind === "plan" ? fact : kind === "fact" ? !fact : row.state !== kind)
    )
      throw new Error("Permission error. Transaction unavailable");
    return row;
  }

  private openPlan(id: string) {
    const plan = this.require(id, "plan");
    if (plan.state !== "planned")
      throw new Error("Conflict error. Plan is closed");
    return plan;
  }

  checkTransfer(
    planId: string,
    transfer: {
      senderWalletId: string;
      recipientWalletId: string;
      currencyId: string;
      targetCurrencyId: string;
      credit: string;
      purpose: string;
    },
    expectedRemaining?: string,
  ) {
    const plan = this.openPlan(planId);
    const { remaining } = this.progress(plan);
    if (expectedRemaining !== undefined && !remaining.eq(expectedRemaining))
      throw new Error("Conflict error. The remaining plan amount has changed");
    if (
      plan.transfer?.senderWalletId !== transfer.senderWalletId ||
      plan.transfer.recipientWalletId !== transfer.recipientWalletId ||
      plan.currencyId !== transfer.currencyId ||
      plan.currencyId !== transfer.targetCurrencyId ||
      plan.purpose !== transfer.purpose ||
      remaining.lt(transfer.credit)
    )
      throw new Error("Conflict error. The transfer does not match the plan");
    return remaining.eq(transfer.credit);
  }

  private compatible(a: IEntryTerms, b: IEntryTerms) {
    if (a.direction !== b.direction || a.currencyId !== b.currencyId)
      throw new Error("Validation error. Direction and currency must match");
  }

  private signed(row: IEntryTerms, amount = new Money(row.amount)) {
    return row.direction === "income" ? amount : amount.negated();
  }

  private progress(row: ITransactionRecord) {
    const parts = this.parts.get(row.id) ?? [];
    const total = parts.reduce(
      (sum, part) => sum.plus(part.amount),
      new Money(0),
    );
    const remaining =
      row.state === "planned"
        ? Money.max(0, new Money(row.amount).minus(total))
        : new Money(0);
    return { parts, total, remaining };
  }

  private plan(
    row: ITransactionRecord,
    calendar: Intl.DateTimeFormat,
  ): ITransactionPlan {
    const { parts, total, remaining } = this.progress(row);
    const last = parts.reduce(
      (latest, { fact }) => (latest > fact.eventAt ? latest : fact.eventAt),
      "",
    );
    // Compare the viewer's calendar dates. A local day can span 23 or 25 hours.
    const day = (instant: string) => {
      const fields = Object.fromEntries(
        calendar
          .formatToParts(new Date(instant))
          .map(({ type, value }) => [type, Number(value)]),
      );
      return (
        new Date(0).setUTCFullYear(fields.year, fields.month - 1, fields.day) /
        86400000
      );
    };
    return {
      ...row,
      fulfilled: total.toFixed(),
      remaining: remaining.toFixed(),
      variance: last
        ? this.signed(row, total.minus(row.amount)).toFixed()
        : null,
      delayDays: last ? day(last) - day(row.eventAt) : null,
      fulfilments: parts.map(({ fact, amount }) => ({
        transactionId: fact.id,
        amount: amount.toFixed(),
      })),
    };
  }

  private available(row: ITransactionRecord) {
    return new Money(row.amount).minus(this.used.get(row.id) ?? 0);
  }

  page(input: {
    limit?: number;
    offset?: number;
    senderWalletId?: string;
    state?: "planned";
    timeZone?: string;
  }): ITransactionPage {
    const calendar = new Intl.DateTimeFormat("en-US", {
      timeZone: input.timeZone ?? "UTC",
    });
    const totals = new Map<string, Decimal>();
    const items = [...this.records.values()]
      .filter(
        (row) =>
          (!input.state || row.state === input.state) &&
          (!input.senderWalletId ||
            row.transfer?.senderWalletId === input.senderWalletId),
      )
      .sort(
        (a, b) =>
          (input.state === "planned" ? -1 : 1) *
            b.eventAt.localeCompare(a.eventAt) ||
          b.createdAt.localeCompare(a.createdAt) ||
          a.id.localeCompare(b.id),
      )
      .map((row): ITransactionFact | ITransactionPlan => {
        if (row.state !== "recorded" && row.state !== "posted")
          return this.plan(row, calendar);
        const actual = row.replacedById ? new Money(0) : this.signed(row);
        totals.set(
          row.currencyId,
          (totals.get(row.currencyId) ?? new Money(0)).plus(actual),
        );
        return {
          ...row,
          allocations: this.allocations.get(row.id) ?? [],
          signedAmount: actual.toFixed(),
          available: row.replacedById ? "0" : this.available(row).toFixed(),
        };
      });
    const start = input.offset ?? 0;
    return {
      count: items.length,
      items: items.slice(start, start + (input.limit ?? 50)),
      totals: [...totals].map(([currencyId, actual]) => ({
        currencyId,
        actual: actual.toFixed(),
      })),
    };
  }

  async create(
    terms: IEntryTerms,
    state: "planned" | "recorded",
    allocations: IAllocation[] = [],
  ) {
    const row = await this.transactions.insertEntry(terms, state);
    if (allocations.length) await this.allocate(row, allocations);
    return row.id;
  }

  async copy(planId: string, eventAt: string) {
    const plan = this.require(planId, "plan");
    const id = await this.create({ ...plan, eventAt }, "planned");
    await this.links.recordOrigin(id, planId);
    return id;
  }

  async finish(planId: string, state: "done" | "cancelled") {
    this.openPlan(planId);
    if (state === "done" && !this.parts.has(planId))
      throw new Error("Conflict error. Completion requires a fulfilment");
    await this.transactions.finishPlan(planId, state);
    return planId;
  }

  async allocate(
    fact: ITransactionRecord,
    allocations: IAllocation[],
    replacement = false,
  ) {
    if (fact.replacedById)
      throw new Error("Conflict error. Fact already replaced");
    const seen = new Set<string>();
    let left = this.available(fact);
    for (const part of allocations) {
      if (seen.has(part.planId))
        throw new Error("Validation error. Repeated plan");
      seen.add(part.planId);
      const plan = replacement
        ? this.require(part.planId, "plan")
        : this.openPlan(part.planId);
      this.compatible(plan, fact);
      const amount = TransactionStatement.amount(
        part.amount,
        Math.min(fact.precision, plan.precision),
      );
      left = left.minus(amount);
      if (left.lt(0))
        throw new Error("Conflict error. Allocation exceeds available amount");
      await this.links.fulfil(fact.id, plan.id, amount.toFixed());
      if (part.complete) await this.transactions.finishPlan(plan.id, "done");
    }
    return fact.id;
  }

  async replace(
    factId: string,
    terms: IEntryTerms | string,
    parts?: Omit<IAllocation, "complete">[],
  ) {
    const previous = this.require(factId, "recorded");
    if (previous.replacedById)
      throw new Error("Conflict error. Fact already replaced");
    const matching = typeof terms === "string";
    const next: ITransactionRecord = matching
      ? this.require(terms, "posted")
      : await this.transactions.insertEntry(terms, "recorded");
    this.compatible(previous, next);
    if (
      matching &&
      (!new Money(previous.amount).eq(next.amount) ||
        next.originId ||
        this.used.has(next.id))
    )
      throw new Error(
        "Conflict error. Posted movement already used or amount differs",
      );
    const prior = new Map<string, Decimal>();
    for (const { planId, amount } of this.allocations.get(factId) ?? []) {
      prior.set(planId, (prior.get(planId) ?? new Money(0)).plus(amount));
    }
    if (
      parts &&
      (parts.length !== prior.size ||
        parts.some((part) => !prior.has(part.planId)))
    )
      throw new Error(
        "Validation error. Redistribute only the original fulfilments",
      );
    if (!parts && prior.size > 1 && !new Money(previous.amount).eq(next.amount))
      throw new Error("Validation error. Supply the corrected split");
    const allocations =
      parts ??
      [...prior].map(([planId, amount]) => ({
        planId,
        amount: amount.eq(previous.amount) ? next.amount : amount.toFixed(),
      }));
    await this.links.recordOrigin(next.id, previous.id);
    await this.allocate(
      next,
      allocations.map((part) => ({ ...part, complete: false })),
      true,
    );
    return next.id;
  }
}

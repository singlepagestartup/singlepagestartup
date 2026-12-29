export interface IEntryTerms {
  eventDate: string;
  direction: "income" | "expense";
  purpose: string;
  amount: string;
  currencyId: string;
}

export interface IAllocation {
  planId: string;
  amount: string;
  complete: boolean;
}

export interface IJournalRecord extends IEntryTerms {
  id: string;
  createdAt: string;
  state: "planned" | "done" | "cancelled" | "recorded" | "posted";
  precision: number;
  originId?: string;
  replacedById?: string;
}

export interface IJournalPlan extends IJournalRecord {
  fulfilled: string;
  remaining: string;
  variance: string | null;
  delayDays: number | null;
  fulfilments: { transactionId: string; amount: string }[];
}

export interface IJournalFact extends IJournalRecord {
  allocations: Omit<IAllocation, "complete">[];
  signedAmount: string;
  available: string;
}

export interface IJournalPage {
  count: number;
  items: (IJournalPlan | IJournalFact)[];
  totals: { currencyId: string; actual: string }[];
}

export interface IJournalResult {
  transactionId: string;
}

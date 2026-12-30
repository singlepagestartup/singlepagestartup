export interface IEntryTerms {
  transfer?: { senderWalletId: string; recipientWalletId: string };
  eventAt: string;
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

export interface ITransactionRecord extends IEntryTerms {
  id: string;
  eventDate: string;
  createdAt: string;
  state: "planned" | "done" | "cancelled" | "recorded" | "posted";
  precision: number;
  originId?: string;
  replacedById?: string;
}

export interface ITransactionPlan extends ITransactionRecord {
  fulfilled: string;
  remaining: string;
  variance: string | null;
  delayDays: number | null;
  fulfilments: { transactionId: string; amount: string }[];
}

export interface ITransactionFact extends ITransactionRecord {
  allocations: Omit<IAllocation, "complete">[];
  signedAmount: string;
  available: string;
}

export interface ITransactionPage {
  count: number;
  items: (ITransactionPlan | ITransactionFact)[];
  totals: { currencyId: string; actual: string }[];
}

export interface ITransactionResult {
  transactionId: string;
}

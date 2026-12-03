import * as pg from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";

type ProviderResolution = (
  | { kind: "no-charge"; reference: string }
  | {
      kind: "charged";
      reference: string;
      usd: string;
      inputTokens: number;
      outputTokens: number;
    }
) & { recordedAt: string };

type StoredProviderWork = Omit<
  IProviderWork,
  "connectionId" | "executorId" | "resolution"
> & { resolution?: ProviderResolution };

export interface IProviderWork {
  providerMode?: "identity" | "server";
  providerSettlement?: "external";
  executorId?: string;
  connectionId?: string;
  provider: "openrouter" | "openai";
  externalAccount: string;
  model: string;
  state:
    | "dispatching"
    | "unknown"
    | "received"
    | "settled"
    | "delivered"
    | "stale"
    | "failed";
  providerRequestId?: string;
  usd?: string;
  basis?: "provider" | "rate-card" | "owner-statement";
  inputTokens?: number;
  outputTokens?: number;
  audioSeconds?: string;
  reconcileRequested?: boolean;
  checkedAt?: string;
  uncoveredCostSps?: string;
  uncoveredCostUsd?: string;
  resolution?: ProviderResolution & { actorId: string };
}
export interface IWorkFundingSnapshot {
  payer: "customer" | "store-owner";
  actualCost?: true;
  payerWalletId: string;
  recipientWalletId: string;
  provider?: { subjectId: string; walletId: string };
  precision: number;
  assignmentId?: string;
  orderId?: string;
  requestMarkupPercent?: string;
  requestHoldId?: string;
}
export interface IWorkFundingSource {
  payer: IWorkFundingSnapshot["payer"];
  actualCost?: true;
  requestMarkupPercent?: string;
}

export const moduleName = "sps_rc";
export const table = "subject_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    variant: pg.text("variant").notNull().default("work"),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "cascade" }),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    subjectId: pg
      .uuid("subject_id")
      .notNull()
      .references(() => Subject.id, { onDelete: "restrict" }),
    operationKey: pg.text("operation_key"),
    providerWork: pg.jsonb("provider_work").$type<StoredProviderWork>(),
    workFunding: pg.jsonb("work_funding").$type<IWorkFundingSource>(),
  },
  (t) => [
    pg.index("rc_work_operation_key").on(t.operationKey),
    pg.index("rc_transaction_subjects").on(t.transactionId, t.variant),
  ],
);

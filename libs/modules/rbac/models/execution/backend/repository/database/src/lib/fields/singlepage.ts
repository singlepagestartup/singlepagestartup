import * as pg from "drizzle-orm/pg-core";
import type {
  IWorkRequest,
  IImageWorkOptions,
  TWorkDecisionAnswer,
  workDecisionBody,
} from "@sps/shared-third-parties";
import type {
  IProviderTerms,
  IProviderCapability,
  IProviderType,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

import type {
  ICustomerWorkCartSelection,
  ICustomerWorkReply,
  ICustomerWorkSourceVersion,
} from "@sps/rbac/models/subject/sdk/model";

export type TExecutionState =
  | "reserved"
  | "dispatching"
  | "unknown"
  | "received"
  | "settled"
  | "delivered"
  | "failed"
  | "stale";
export interface IWorkResult {
  checkpoint?: IWorkRequest["checkpoint"];
  compacted?: boolean;
  decisionAnswer?: TWorkDecisionAnswer;
  providerRequestId: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    audioSeconds?: string;
    usd: string;
    basis: "provider" | "rate-card" | "owner-statement";
  };
  text: string;
  actionId?: string;
  cartSelection?: ICustomerWorkCartSelection;
  embeddings?: { model: string; dimensions: number; values: number[][] };
  indexing?: { sourceId: string; contentHash: string; indexKey: string };
  /** Internal direct-message handoff. The file stays in private storage. */
  imageRequest?: { modelId: string; prompt: string };
  imageAttachment?: {
    id: string;
    name: string;
    digest: string;
    mimeType: string;
    size: number;
  };
  artifact?: {
    imageOptions?: IImageWorkOptions;
    originalFileId: string;
    previewFileId?: string;
    publicationId: string;
  };
}

export interface IExecutionTerms extends Omit<
  IProviderTerms,
  "maxOutputTokens"
> {
  /** Absent when the provider determines the reply length. */
  maxOutputTokens?: number;
}

export interface IWorkBudget {
  scope: "task" | "stage" | "message";
  precision?: number;
  stageAmount?: string;
  taskAmount?: string;
  runAmount?: string;
}

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg
    .timestamp("created_at", { withTimezone: true, precision: 3 })
    .notNull()
    .defaultNow(),
  updatedAt: pg
    .timestamp("updated_at", { withTimezone: true, precision: 3 })
    .notNull()
    .defaultNow(),
  sourceVersions: pg
    .jsonb("source_versions")
    .$type<ICustomerWorkSourceVersion[]>()
    .default([])
    .notNull(),
  stepKey: pg.text("step_key").notNull().default("reply"),
  requestDigest: pg.text("request_digest"),
  decisionInput: pg
    .jsonb("decision_input")
    .$type<
      | IWorkRequest["messages"]
      | NonNullable<ReturnType<typeof workDecisionBody>>
    >(),
  publicationId: pg.uuid("publication_id"),
  assignmentRevision: pg.integer("assignment_revision"),
  capability: pg.text("capability").$type<IProviderCapability>().notNull(),
  currencyId: pg.uuid("currency_id").notNull(),
  providerConnectionId: pg.uuid("provider_connection_id"),
  providerIdentityId: pg.uuid("provider_identity_id"),
  credentialVersion: pg.uuid("credential_version"),
  providerMode: pg
    .text("provider_mode", { enum: ["identity", "server"] })
    .notNull()
    .default("identity"),
  provider: pg.text("provider").$type<IProviderType>().notNull(),
  externalAccount: pg.text("external_account").notNull(),
  model: pg.text("model").notNull(),
  terms: pg.jsonb("terms").$type<IExecutionTerms>().notNull(),
  maximum: pg.numeric("maximum", { precision: 44, scale: 18 }).notNull(),
  budget: pg.jsonb("budget").$type<IWorkBudget>(),
  state: pg.text("state").$type<TExecutionState>().notNull(),
  result: pg.jsonb("result").$type<IWorkResult>(),
  providerRequestId: pg.text("provider_request_id"),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};

import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "sps_h";
export const table = "page";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});

export const PageSearchDocument = pgTable(
  "page_search_document",
  {
    pathname: pgCore.text().notNull(),
    language: pgCore.text().notNull(),
    titleTerms: pgCore.text("title_terms").array().notNull(),
    pathTerms: pgCore.text("path_terms").array().notNull(),
    bodyTerms: pgCore.text("body_terms").array().notNull(),
    terms: pgCore
      .text()
      .array()
      .generatedAlwaysAs(sql`title_terms || path_terms || body_terms`),
    scanId: pgCore.uuid("scan_id").notNull(),
  },
  (document) => [
    pgCore.primaryKey({ columns: [document.language, document.pathname] }),
    pgCore.index("sps_h_page_search_terms").using("gin", document.terms),
  ],
);

export interface IPageSearchCursor {
  pageId: string;
  bindings?: string[];
}

export const PageSearchScan = pgTable("page_search_scan", {
  id: pgCore.boolean().primaryKey().default(true),
  scanId: pgCore.uuid("scan_id").notNull().defaultRandom(),
  cursor: pgCore.jsonb().$type<IPageSearchCursor>(),
  failed: pgCore.boolean().notNull().default(false),
  partial: pgCore.boolean().notNull().default(true),
  nextAt: pgCore
    .timestamp("next_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  leaseId: pgCore.uuid("lease_id"),
  leaseUntil: pgCore.timestamp("lease_until", { withTimezone: true }),
});

// Installation-local state. The Page dump and seed only use Table.
export const PageIndexingDocument = pgTable(
  "page_indexing_document",
  {
    origin: pgCore.text().notNull(),
    pathname: pgCore.text().notNull(),
    observedHash: pgCore.text("observed_hash"),
    referenceHash: pgCore.text("reference_hash"),
    baselinePending: pgCore.boolean("baseline_pending").notNull(),
    scanId: pgCore.uuid("scan_id").notNull(),
  },
  (document) => [
    pgCore.primaryKey({ columns: [document.origin, document.pathname] }),
  ],
);

export const PageIndexingScan = pgTable("page_indexing_scan", {
  origin: pgCore.text().primaryKey(),
  version: pgCore.integer().notNull(),
  baselined: pgCore.boolean().notNull().default(false),
  scheduledDate: pgCore.text("scheduled_date"),
  leaseId: pgCore.uuid("lease_id"),
  leaseUntil: pgCore.timestamp("lease_until", { withTimezone: true }),
  retryAt: pgCore.timestamp("retry_at", { withTimezone: true }),
  summary: pgCore.jsonb().$type<{
    status: "running" | "complete" | "failed";
    baseline: boolean;
    total: number;
    read: number;
    created: number;
    changed: number;
    skipped: number;
    submitted: number;
    completedAt?: string;
    error?: string;
  }>(),
});

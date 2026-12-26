import { sql } from "drizzle-orm";
import {
  pgSchema,
  text,
  jsonb,
  timestamp,
  bigint,
  index,
  uniqueIndex,
  boolean,
  integer,
  primaryKey,
  uuid,
} from "drizzle-orm/pg-core";
import type { IDiagnosticEvent } from "@sps/shared-utils";

export const consistency = pgSchema("sps_consistency");

export const consistencyState = consistency.table("state", {
  id: text("id").primaryKey(),
  value: text("value").notNull(),
});

export const consistencyGenerations = consistency.table("generation", {
  key: text("key").primaryKey(),
  version: bigint("version", { mode: "bigint" })
    .notNull()
    .default(sql`0`),
});

export const consistencyOutbox = consistency.table(
  "outbox",
  {
    id: text("id")
      .primaryKey()
      .default(sql`gen_random_uuid()::text`),
    operationId: text("operation_id").notNull(),
    keys: jsonb("keys").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    processed: boolean("processed").notNull().default(false),
  },
  (t) => [index("consistency_outbox_pending").on(t.processed, t.createdAt)],
);

export const consistencyDelivery = consistency.table(
  "delivery",
  {
    sequence: bigint("sequence", { mode: "bigint" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    eventId: text("event_id").notNull().unique(),
    keys: jsonb("keys").$type<string[]>().notNull(),
    versions: jsonb("versions").$type<Record<string, string>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("consistency_delivery_created").on(t.createdAt)],
);

export const consistencyQueries = consistency.table(
  "query",
  {
    ref: text("ref").primaryKey(),
    fingerprint: text("fingerprint").unique(),
    identity: text("identity").notNull(),
    auth: text("auth").notNull(),
    dependencies: jsonb("dependencies")
      .$type<Record<string, string>>()
      .notNull(),
    collections: jsonb("collections")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    retainUntil: timestamp("retain_until", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '12 hours 7 minutes'`),
  },
  (t) => [
    index("consistency_query_expiry").on(t.expiresAt),
    index("consistency_query_retention").on(t.retainUntil),
    index("consistency_query_dependencies").using("gin", t.dependencies),
  ],
);

export const consistencyResources = consistency.table("resource", {
  resource: text("resource").primaryKey(),
  topic: text("topic").notNull(),
  columns: jsonb("columns").$type<Record<string, string>>().notNull(),
});

// Local import identity. Never include these keys in an exported snapshot.
export const transfer = pgSchema("sps_transfer");
export const importedRecords = transfer.table(
  "record",
  {
    source: text("source").notNull(),
    resource: text("resource").notNull(),
    sourceId: text("source_id").notNull(),
    localId: text("local_id").notNull(),
    version: timestamp("version", {
      withTimezone: true,
      precision: 3,
    }).notNull(),
    fingerprint: text("fingerprint").notNull(),
  },
  (row) => [
    primaryKey({ columns: [row.source, row.resource, row.sourceId] }),
    uniqueIndex("transfer_local_record").on(
      row.resource,
      row.localId,
      row.source,
    ),
  ],
);

// One membership per currently hidden row. A restore replays only its own batch.
export const cascadeDeletions = transfer.table(
  "cascade_deletion",
  {
    resource: text("resource").notNull(),
    localId: text("local_id").notNull(),
    operation: uuid("operation").notNull(),
    position: integer("position").notNull(),
    deletedAt: timestamp("deleted_at", {
      withTimezone: true,
      precision: 3,
    }).notNull(),
  },
  (row) => [
    primaryKey({ columns: [row.resource, row.localId] }),
    uniqueIndex("cascade_deletion_order").on(row.operation, row.position),
  ],
);

// Private, installation-scoped diagnostic index. The consistency catalog only
// registers domain repositories; these tables have no public CRUD routes.
export const diagnostics = pgSchema("sps_diagnostics");

export const diagnosticsEvents = diagnostics.table(
  "event",
  {
    source: text("source").notNull(),
    eventId: uuid("event_id").notNull(),
    occurredAt: timestamp("occurred_at", {
      withTimezone: true,
      precision: 3,
    }).notNull(),
    event: text("event").notNull(),
    method: text("method"),
    route: text("route"),
    status: integer("status"),
    requestId: uuid("request_id"),
    subjectId: uuid("subject_id"),
    summary: text("summary").notNull(),
    record: jsonb("record").$type<IDiagnosticEvent>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.eventId] }),
    index("diagnostics_event_time").on(
      table.source,
      table.occurredAt,
      table.eventId,
    ),
    index("diagnostics_event_request_time")
      .on(table.source, table.requestId, table.occurredAt, table.eventId)
      .where(sql`${table.requestId} is not null`),
    index("diagnostics_event_subject_time")
      .on(table.source, table.subjectId, table.occurredAt, table.eventId)
      .where(sql`${table.subjectId} is not null`),
  ],
);

export const diagnosticsDelivery = diagnostics.table(
  "delivery",
  {
    source: text("source").notNull(),
    stream: text("stream").notNull(),
    cursor: text("cursor"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    lastDeliveryAt: timestamp("last_delivery_at", {
      withTimezone: true,
    }).notNull(),
    gapAt: timestamp("gap_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.source, table.stream] })],
);

export const diagnosticsCleanup = diagnostics.table("cleanup", {
  source: text("source").primaryKey(),
  lastPurgeAt: timestamp("last_purge_at", { withTimezone: true }).notNull(),
  deleted: integer("deleted").notNull(),
  oldestExpiredAgeMs: bigint("oldest_expired_age_ms", {
    mode: "number",
  }).notNull(),
});

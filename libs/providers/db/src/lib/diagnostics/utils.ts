import { createHash } from "node:crypto";
import {
  diagnosticValues,
  type DiagnosticSelection,
} from "@sps/shared-utils/diagnostics";
import type {
  IDiagnosticEvent,
  IDiagnosticQuery,
  IDiagnosticRow,
} from "@sps/shared-utils";

export const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
const PERIODS = {
  hour: { duration: 60 * 60 * 1000, bins: 30 },
  day: { duration: 24 * 60 * 60 * 1000, bins: 24 },
  retention: { duration: RETENTION_MS, bins: 28 },
};

export const FILTERS = ["status", "route", "event", "summary"] as const;
export type DiagnosticFilter = (typeof FILTERS)[number];
export const isDiagnosticUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export class InvalidDiagnosticsQuery extends Error {
  constructor() {
    super("Invalid diagnostics query");
  }
}

interface ICursorBase {
  fingerprint: string;
  until: string;
}

interface IEventCursor extends ICursorBase {
  kind: "events";
  occurredAt: string;
  id: string;
}

interface IRouteCursor extends ICursorBase {
  kind: "summary";
  last: string;
  route: string;
}

type DiagnosticCursor = IEventCursor | IRouteCursor;

export interface IQueryContext {
  source: string;
  serverTime: string;
  cutoff: string;
  until: string;
  start: number;
  binWidth: number;
  binCount: number;
  bin?: number;
  query?: string;
  scope: NonNullable<IDiagnosticQuery["scope"]>;
  filters: Record<DiagnosticFilter, DiagnosticSelection | undefined>;
  limit: number;
  fingerprint: string;
  cursor?: DiagnosticCursor;
}

export function queryContext(
  source: string,
  now: Date,
  query: IDiagnosticQuery,
  kind: DiagnosticCursor["kind"],
): IQueryContext {
  const period = Object.hasOwn(PERIODS, query.period)
    ? PERIODS[query.period]
    : undefined;
  const untilMs =
    query.until === undefined ? now.getTime() : Date.parse(query.until);
  const scope = query.scope ?? "both";
  const limit = query.limit ?? 50;
  if (
    !period ||
    !Number.isFinite(untilMs) ||
    untilMs > now.getTime() ||
    (query.cursor !== undefined && query.until === undefined) ||
    !["requestId", "subjectId", "both"].includes(scope) ||
    (query.query !== undefined && !isDiagnosticUuid(query.query)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (query.bin !== undefined &&
      (!Number.isInteger(query.bin) ||
        query.bin < 0 ||
        query.bin >= period.bins))
  ) {
    throw new InvalidDiagnosticsQuery();
  }
  const filters = {} as IQueryContext["filters"];
  for (const name of FILTERS) {
    const selection = query[name];
    if (selection === undefined) {
      continue;
    }
    const values = diagnosticValues(selection);
    if (
      !Array.isArray(values) ||
      values.length > 100 ||
      values.some((value) => typeof value !== "string" || value.length > 1024)
    ) {
      throw new InvalidDiagnosticsQuery();
    }
    const unique = [...new Set(values)].sort();
    filters[name] = Array.isArray(selection) ? unique : { exclude: unique };
  }
  const until = new Date(untilMs).toISOString();
  const search = query.query?.toLowerCase();
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        source,
        query.period,
        until,
        search,
        scope,
        query.bin,
        filters,
      ]),
    )
    .digest("hex");
  const cursor = decodeCursor(query.cursor, kind, fingerprint, until);
  return {
    source,
    serverTime: now.toISOString(),
    cutoff: new Date(now.getTime() - RETENTION_MS).toISOString(),
    until,
    start: untilMs - period.duration,
    binWidth: period.duration / period.bins,
    binCount: period.bins,
    bin: query.bin,
    query: search,
    scope,
    filters,
    limit,
    fingerprint,
    cursor,
  };
}

function decodeCursor(
  token: string | undefined,
  kind: DiagnosticCursor["kind"],
  fingerprint: string,
  until: string,
): DiagnosticCursor | undefined {
  if (token === undefined) {
    return;
  }
  try {
    if (token.length > 4096 || !/^[a-z0-9_-]+$/i.test(token)) {
      throw new InvalidDiagnosticsQuery();
    }
    const cursor = JSON.parse(
      Buffer.from(token, "base64url").toString("utf8"),
    ) as DiagnosticCursor;
    if (
      cursor.kind !== kind ||
      cursor.fingerprint !== fingerprint ||
      cursor.until !== until
    ) {
      throw new InvalidDiagnosticsQuery();
    }
    if (cursor.kind === "events") {
      if (
        !Number.isFinite(Date.parse(cursor.occurredAt)) ||
        !isDiagnosticUuid(cursor.id)
      ) {
        throw new InvalidDiagnosticsQuery();
      }
    } else if (
      typeof cursor.last !== "string" ||
      !Number.isFinite(Date.parse(cursor.last)) ||
      cursor.last !== new Date(cursor.last).toISOString() ||
      typeof cursor.route !== "string" ||
      cursor.route.length > 1024
    ) {
      throw new InvalidDiagnosticsQuery();
    }
    return cursor;
  } catch {
    throw new InvalidDiagnosticsQuery();
  }
}

export function encodeCursor(cursor: DiagnosticCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function asIso(value: Date | string | null | undefined) {
  return value == null ? undefined : new Date(value).toISOString();
}

/** Every result expires at the earliest expiring event that contributed to it. */
export function nextExpiry(...oldest: (Date | string | null | undefined)[]) {
  const times = oldest
    .filter((value) => value != null)
    .map((value) => new Date(value!).getTime());
  return times.length
    ? new Date(Math.min(...times) + RETENTION_MS).toISOString()
    : undefined;
}

export interface IEventRow {
  event_id: string;
  occurred_at: Date | string;
  event: string;
  method: string | null;
  route: string | null;
  status: number | null;
  summary: string;
}

export function toRow(row: IEventRow): IDiagnosticRow {
  return {
    eventId: row.event_id,
    occurredAt: new Date(row.occurred_at).toISOString(),
    event: row.event,
    method: row.method ?? undefined,
    route: row.route ?? undefined,
    status: row.status ?? undefined,
    summary: row.summary,
  };
}

/** The collector already validates allowed values. Keep the persisted envelope
 * limited to the public projection, and attribute only confirmed subjects. */
export function eventProjection(input: IDiagnosticEvent): IDiagnosticEvent {
  return {
    eventId: input.eventId.toLowerCase(),
    occurredAt: new Date(input.occurredAt).toISOString(),
    event: input.event,
    method: input.method,
    route: input.route,
    status: input.status,
    category: input.category,
    reason: input.reason,
    actor: input.actor,
    subjectId: input.actor === "subject" ? input.subjectId : undefined,
    requestId: input.requestId,
    traceId: input.traceId,
    parentRequestId: input.parentRequestId,
    downstreamRequestId: input.downstreamRequestId,
    elapsedMs: input.elapsedMs,
    code: input.code,
    attempts: input.attempts,
    ids: input.ids,
    operation: input.operation && {
      stage: input.operation.stage,
      attachmentCount: input.operation.attachmentCount,
      attachmentBytes: input.operation.attachmentBytes,
      attachmentTypes: input.operation.attachmentTypes,
    },
    locations: input.locations?.map((location) => ({
      frames: location.frames,
      code: location.code,
    })),
  };
}

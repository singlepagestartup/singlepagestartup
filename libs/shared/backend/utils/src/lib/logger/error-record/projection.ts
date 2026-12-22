import { randomUUID } from "node:crypto";
import type { IDiagnosticEvent } from "@sps/shared-utils";
import { categoryStatus } from "../../http-error/type";

export const diagnosticsVersion = 1;

export function validDiagnosticsSource(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value)
  );
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, pattern: RegExp, max: number) {
  return typeof value === "string" && value.length <= max && pattern.test(value)
    ? value
    : undefined;
}

function member<T extends string>(value: unknown, choices: readonly T[]) {
  return typeof value === "string" && choices.includes(value as T)
    ? (value as T)
    : undefined;
}

function integer(value: unknown, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
    ? value
    : undefined;
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const driverCode =
  /^(?:23505|23503|23502|23514|40001|40P01|42P01|42703|53300|57P01|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOENT|EACCES|ENOSPC)$/;
const reasons = [
  "invalid_json",
  "token_expired",
  "invalid_token",
  "duplicate_entity",
];
const methods = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
  "CONNECT",
  "TRACE",
  "OTHER",
];
const stages = [
  "chat.access",
  "message.parse",
  "thread.resolve",
  "order-support.message",
  "employee-training.message",
  "message.prepare",
  "attachment.validate",
  "message.persist",
  "message.read",
];
const attachmentFamilies = [
  "audio",
  "video",
  "image",
  "text",
  "application",
  "other",
];
const frame =
  /^(?:libs|apps|node_modules|dist)\/[\w@./-]+\.[cm]?[jt]sx?:\d{1,8}:\d{1,8}$/;
const route =
  /^(?:unmatched|\/(?:[A-Za-z0-9_.-]+|:[A-Za-z][A-Za-z0-9_]*|\*)?(?:\/(?:[A-Za-z0-9_.-]+|:[A-Za-z][A-Za-z0-9_]*|\*))*\/?)$/;

function id(value: unknown) {
  return text(value, uuid, 36);
}

function timestamp(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value
    ? value
    : undefined;
}

/** The same limited fields travel from logger to journal to the private index. */
function project(
  record: Record<string, unknown>,
  eventId: string,
  occurredAt: string,
): IDiagnosticEvent {
  const actor = member(record.actor, [
    "anonymous",
    "unverified",
    "subject",
    "operator",
  ] as const);
  const status = integer(record.status, 599);
  const ids = Object.fromEntries(
    Object.entries(object(record.ids))
      .slice(0, 24)
      .flatMap(([name, value]) => {
        const safe = id(value);
        return /^(?:id|[a-zA-Z][a-zA-Z0-9]{0,61}Id)$/.test(name) && safe
          ? [[name, safe]]
          : [];
      }),
  );
  const operation = object(record.operation);
  const stage = member(operation.stage, stages);
  const attachmentTypes = Array.isArray(operation.attachmentTypes)
    ? operation.attachmentTypes
        .slice(0, 8)
        .flatMap((value) => member(value, attachmentFamilies) ?? [])
    : undefined;
  const locations = Array.isArray(record.locations)
    ? record.locations
        .slice(0, 4)
        .map((value) => {
          const location = object(value);
          return {
            frames: Array.isArray(location.frames)
              ? location.frames
                  .slice(0, 8)
                  .flatMap((value) => text(value, frame, 240) ?? [])
              : [],
            code: text(location.code, driverCode, 16),
          };
        })
        .filter((value) => value.frames.length || value.code)
    : undefined;
  return {
    eventId,
    occurredAt,
    event:
      text(record.event, /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+){0,7}$/, 96) ??
      "unknown.error",
    requestId: id(record.requestId),
    traceId: id(record.traceId),
    parentRequestId: id(record.parentRequestId),
    downstreamRequestId: id(record.downstreamRequestId),
    method: member(record.method, methods),
    route: text(record.route, route, 512),
    status: status !== undefined && status >= 100 ? status : undefined,
    category: member(record.category, Object.keys(categoryStatus)),
    reason: member(record.reason, reasons),
    elapsedMs: integer(record.elapsedMs),
    actor,
    subjectId: actor === "subject" ? id(record.subjectId) : undefined,
    ids: Object.keys(ids).length ? ids : undefined,
    operation: stage
      ? {
          stage,
          attachmentCount: integer(operation.attachmentCount),
          attachmentBytes: integer(operation.attachmentBytes),
          attachmentTypes,
        }
      : undefined,
    code: text(record.code, driverCode, 16),
    attempts: integer(record.attempts, 1000),
    locations: locations?.length ? locations : undefined,
  };
}

/** Only an errorEvent provider assigns the protocol marker and source. */
export function versionedDiagnostic(record: Record<string, unknown>) {
  const source = process.env.SPS_DIAGNOSTICS_SOURCE;
  return {
    ...project(
      record,
      id(record.eventId) ?? randomUUID(),
      timestamp(record.occurredAt) ?? new Date().toISOString(),
    ),
    diagnosticsVersion,
    diagnosticsSource: validDiagnosticsSource(source) ? source : undefined,
  };
}

/** Revalidate the wire format independently at the collector. No ID or time is generated here. */
export function readDiagnostic(
  value: unknown,
  source: string,
): IDiagnosticEvent | undefined {
  const record = object(value);
  if (
    record.diagnosticsVersion !== diagnosticsVersion ||
    record.diagnosticsSource !== source ||
    (record.level !== undefined && record.level !== 50)
  ) {
    return undefined;
  }
  const eventId = id(record.eventId);
  const occurredAt = timestamp(record.occurredAt);
  if (!eventId || !occurredAt) {
    return undefined;
  }
  return project(record, eventId, occurredAt);
}

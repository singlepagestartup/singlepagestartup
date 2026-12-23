import type {
  DiagnosticSelection,
  IDiagnosticEvent,
} from "../types/diagnostics";

export type * from "../types/diagnostics";

export function diagnosticValues(
  selection: DiagnosticSelection = [],
): string[] {
  return Array.isArray(selection) ? selection : selection.exclude;
}

export function matchesDiagnosticValue(
  selection: DiagnosticSelection | undefined,
  value: string,
) {
  if (!selection) {
    return true;
  }
  return Array.isArray(selection)
    ? selection.includes(value)
    : !selection.exclude.includes(value);
}

export function diagnosticCode(event: IDiagnosticEvent) {
  return event.code ?? event.locations?.find((location) => location.code)?.code;
}

/** Persist the same bounded description used by the Error column and its filter. */
export function diagnosticSummary(event: IDiagnosticEvent): string {
  if (event.event === "consistency.renew.exhausted")
    return "Subscription renewal failed";
  if (event.event === "api.telegram.unavailable")
    return "Telegram alert failed";
  switch (event.reason) {
    case "invalid_json":
      return "Invalid JSON in request body";
    case "duplicate_entity":
      return "Duplicate record";
    case "invalid_token":
      return "Invalid token";
    case "token_expired":
      return "Token expired";
  }
  switch (diagnosticCode(event)) {
    case "ETIMEDOUT":
      return event.operation?.stage === "message.persist"
        ? "Message request timed out"
        : "Operation timed out";
    case "ECONNREFUSED":
      return "Connection refused";
    case "ECONNRESET":
      return "Connection reset";
  }
  if (event.status === 403) return "Access denied";
  if (event.status === 400) return "Request validation failed";
  if (event.event === "runtime.error" && !diagnosticCode(event))
    return "Error without a recorded code";
  return diagnosticCode(event) ?? event.category ?? event.event;
}

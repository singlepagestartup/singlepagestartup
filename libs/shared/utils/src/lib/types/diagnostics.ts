/** Safe projection of one versioned logger record. All timestamps use UTC ISO 8601. */
export interface IDiagnosticEvent {
  eventId: string;
  occurredAt: string;
  event: string;
  method?: string;
  route?: string;
  status?: number;
  category?: string;
  reason?: string;
  actor?: "anonymous" | "unverified" | "subject" | "operator";
  subjectId?: string;
  requestId?: string;
  traceId?: string;
  parentRequestId?: string;
  downstreamRequestId?: string;
  elapsedMs?: number;
  code?: string;
  attempts?: number;
  ids?: Record<string, string>;
  operation?: {
    stage: string;
    attachmentCount?: number;
    attachmentBytes?: number;
    attachmentTypes?: string[];
  };
  locations?: { frames: string[]; code?: string }[];
}

export interface IDiagnosticRow extends Pick<
  IDiagnosticEvent,
  "eventId" | "occurredAt" | "event" | "method" | "route" | "status"
> {
  summary: string;
}
/** Arrays include only those values. An exclusion leaves unseen values selected. */
export type DiagnosticSelection = string[] | { exclude: string[] };

export interface IDiagnosticQuery {
  period: "hour" | "day" | "retention";
  query?: string;
  scope?: "requestId" | "subjectId" | "both";
  /** status is the decimal string or "none". route is METHOD + space + template, or "none". */
  status?: DiagnosticSelection;
  route?: DiagnosticSelection;
  event?: DiagnosticSelection;
  summary?: DiagnosticSelection;
  /** Freeze the chart and page boundaries while navigating. */
  until?: string;
  bin?: number;
  cursor?: string;
  limit?: number;
}
export interface IDiagnosticWindow {
  serverTime: string;
  expiresAt?: string;
}
export interface IDiagnosticPage extends IDiagnosticWindow {
  events: IDiagnosticRow[];
  nextCursor?: string;
  until: string;
}
export interface IDiagnosticDetail extends IDiagnosticWindow {
  record: IDiagnosticEvent;
  requestCount: number;
  subjectCount: number;
  related: IDiagnosticRow[];
}
export interface IDiagnosticSummary extends IDiagnosticWindow {
  until: string;
  /** Relative positions in the returned buckets, facets and route page. */
  aging?: {
    refreshAt: number;
    changes: {
      at: number;
      indices: Partial<
        Record<"status" | "route" | "event" | "summary", number>
      >;
      route?: number;
      bucket?: {
        bin: number;
        group: "server" | "client" | "other";
        selected: boolean;
      };
    }[];
  };
  startedAt?: string;
  lastDeliveryAt?: string;
  gapAt?: string;
  total: number;
  bins: {
    start: string;
    end: string;
    server: number;
    client: number;
    other: number;
  }[];
  facets: Record<
    "status" | "route" | "event" | "summary",
    { value: string; count: number }[]
  >;
  routes: { route: string; count: number; last: string }[];
  nextCursor?: string;
}

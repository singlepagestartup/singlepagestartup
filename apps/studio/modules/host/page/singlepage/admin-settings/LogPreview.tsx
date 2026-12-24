"use client";

import { useState } from "react";
import {
  Diagnostics,
  DiagnosticSheet,
  initialLogView,
  filterDiagnosticById,
  type ILogView,
} from "@sps/shared-frontend-components";
import {
  diagnosticSummary,
  diagnosticValues,
  matchesDiagnosticValue,
  type IDiagnosticEvent,
  type IDiagnosticSummary,
} from "@sps/shared-utils";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import type { IComponentProps } from "./interface";

const until = "2026-12-22T12:00:00.000Z";
const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const at = (minutes: number) =>
  new Date(Date.parse(until) - minutes * 60000).toISOString();
const message = {
  method: "POST",
  route: "/api/social/chats/:id/messages",
  actor: "subject",
  subjectId: id(101),
} as const;
const sample = (
  number: number,
  minutes: number,
  event: Omit<IDiagnosticEvent, "eventId" | "occurredAt">,
): IDiagnosticEvent => ({
  ...event,
  eventId: id(number),
  occurredAt: at(minutes),
});

const fixtures = [
  sample(1, 1, {
    ...message,
    requestId: id(201),
    traceId: id(301),
    event: "api.error",
    status: 500,
    code: "ETIMEDOUT",
    elapsedMs: 523,
    operation: { stage: "message.persist", attachmentCount: 1 },
    locations: [{ frames: ["apps/api/index.js:18:204"] }],
  }),
  sample(2, 1.01, { event: "api.telegram.unavailable", requestId: id(201) }),
  sample(3, 5, {
    event: "api.error",
    method: "GET",
    route: "/api/rbac/subjects/:id",
    status: 403,
    actor: "anonymous",
  }),
  sample(4, 12, {
    event: "runtime.error",
    code: "ECONNREFUSED",
    locations: [{ frames: ["apps/api/index.js:47:81"] }],
  }),
  sample(5, 22, {
    ...message,
    event: "api.error",
    requestId: id(202),
    status: 400,
    reason: "invalid_json",
    elapsedMs: 23,
    operation: { stage: "message.parse" },
  }),
  sample(6, 22.5, {
    event: "consistency.renew.exhausted",
    code: "40P01",
    attempts: 3,
  }),
  sample(7, 35, {
    ...message,
    event: "api.error",
    status: 500,
    requestId: id(203),
    subjectId: id(102),
    code: "ECONNRESET",
  }),
  sample(8, 48, { event: "runtime.error" }),
];

export function LogPreview({
  mode,
}: {
  mode: NonNullable<IComponentProps["logState"]>;
}) {
  const [unavailable, setUnavailable] = useState(mode === "unavailable");
  const [state, set] = useState<ILogView>(
    mode === "expired"
      ? { ...initialLogView, selected: id(999) }
      : initialLogView,
  );
  const { query: q } = state;
  const [minutes, size] = {
    hour: [60, 30],
    day: [1440, 24],
    retention: [20160, 28],
  }[q.period];
  const all = mode === "empty" ? [] : fixtures;
  const rows = all
    .map((e) => ({ ...e, summary: diagnosticSummary(e) }))
    .filter(
      (e) =>
        !q.query ||
        (q.scope !== "subjectId" && q.query === e.requestId) ||
        (q.scope !== "requestId" && q.query === e.subjectId),
    );
  const values = (e: (typeof rows)[number]) => ({
    event: e.event,
    status: String(e.status ?? "none"),
    route: e.route ? e.method + " " + e.route : "none",
    summary: e.summary,
  });
  type Column = keyof IDiagnosticSummary["facets"];
  const columns: Column[] = ["event", "status", "route", "summary"];
  const matches = (e: (typeof rows)[number], skip?: Column) =>
    columns.every(
      (k) => k === skip || matchesDiagnosticValue(q[k], values(e)[k]),
    );
  const bins = Array.from({ length: size }, (_, i) => ({
    start: at((minutes * (size - i)) / size),
    end: at((minutes * (size - i - 1)) / size),
    server: 0,
    client: 0,
    other: 0,
  }));
  const index = (time: string) =>
    bins.findIndex((b) => b.start <= time && time < b.end);
  for (const row of rows.filter((e) => matches(e)))
    bins[index(row.occurredAt)][
      !row.status ? "other" : row.status >= 500 ? "server" : "client"
    ]++;
  const selected = rows.filter(
    (e) => q.bin == null || q.bin === index(e.occurredAt),
  );
  const events = selected.filter((e) => matches(e));
  const facets = {} as IDiagnosticSummary["facets"];
  for (const k of columns)
    facets[k] = Array.from(
      new Set([...rows.map((e) => values(e)[k]), ...diagnosticValues(q[k])]),
      (value) => ({
        value,
        count: selected.filter((e) => matches(e, k) && values(e)[k] === value)
          .length,
      }),
    );
  const routes = Array.from(
    new Set(events.map((e) => values(e).route)),
    (route) => {
      const group = events.filter((e) => values(e).route === route);
      return { route, count: group.length, last: group[0].occurredAt };
    },
  );
  const [linked, setLinked] = useState<string>();
  const exit = () => {
    setLinked(undefined);
    set({ ...state, selected: undefined });
  };
  function detail(
    eventId: string,
    close: () => void,
    parent?: string,
  ): React.ReactNode {
    const record = all.find((e) => e.eventId === eventId);

    const related = record?.requestId
      ? all
          .filter((e) => e.requestId === record.requestId)
          .map((e) => ({ ...e, summary: diagnosticSummary(e) }))
      : [];
    return (
      <DiagnosticSheet
        key={eventId}
        id={eventId}
        onClose={close}
        onExit={exit}
        parent={parent}
        result={
          !record
            ? { error: { status: 404 } }
            : {
                data: {
                  serverTime: until,
                  record,
                  requestCount: related.length,
                  subjectCount: all.filter(
                    (e) => e.subjectId && e.subjectId === record.subjectId,
                  ).length,
                  related,
                },
              }
        }
        onFilter={(key, value) => {
          setLinked(undefined);
          set(filterDiagnosticById(key, value));
        }}
        renderSubject={(subject) => (
          <RbacModuleSubject
            key={subject}
            variant="admin-v2-form"
            id={subject}
          />
        )}
        onRelated={setLinked}
        linked={
          !parent &&
          linked &&
          detail(linked, () => setLinked(undefined), eventId)
        }
      />
    );
  }
  return (
    <Diagnostics
      state={state}
      onChange={set}
      onRetry={() => setUnavailable(false)}
      summary={
        unavailable
          ? { error: { status: 503 } }
          : {
              data: {
                serverTime: until,
                until,
                total: events.length,
                bins,
                routes,
                facets,
                ...(all.length > 0 && {
                  startedAt: at(3000),
                  lastDeliveryAt: until,
                }),
              },
            }
      }
      page={
        unavailable
          ? { error: { status: 503 } }
          : { data: { serverTime: until, until, events } }
      }
      detail={state.selected && detail(state.selected, exit)}
    />
  );
}

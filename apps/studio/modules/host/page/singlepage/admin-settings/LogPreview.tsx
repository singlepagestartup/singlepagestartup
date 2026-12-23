import { useState } from "react";
import {
  Diagnostics,
  DiagnosticSheet,
  initialLogView,
  filterById,
  type ILogView,
} from "@sps/shared-frontend-components/singlepage/admin-v2/diagnostics";
import {
  diagnosticSummary,
  diagnosticValues,
  matchesDiagnosticValue,
  type IDiagnosticEvent,
  type IDiagnosticSummary,
} from "@sps/shared-utils/diagnostics";
import { FormRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import type { IComponentProps } from "./interface";

const until = "2026-12-22T12:00:00.000Z";
const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const at = (minutes: number) =>
  new Date(Date.parse(until) - minutes * 60000).toISOString();
const message = {
  method: "POST",
  route: "/api/social/chats/:id/messages",
  requestId: id(201),
  actor: "subject",
  subjectId: id(101),
  traceId: id(301),
} as const;
const fixtures: IDiagnosticEvent[] = [
  {
    ...message,
    event: "api.error",
    status: 500,
    code: "ETIMEDOUT",
    elapsedMs: 523,
    operation: { stage: "message.persist", attachmentCount: 1 },
    locations: [{ frames: ["apps/api/index.js:18:204"] }],
  },
  { event: "api.telegram.unavailable", requestId: id(201) },
  {
    event: "api.error",
    method: "GET",
    route: "/api/rbac/subjects/:id",
    status: 403,
    actor: "anonymous",
  },
  {
    event: "runtime.error",
    code: "ECONNREFUSED",
    locations: [{ frames: ["apps/api/index.js:47:81"] }],
  },
  {
    ...message,
    event: "api.error",
    requestId: id(202),
    status: 400,
    reason: "invalid_json",
    elapsedMs: 23,
    operation: { stage: "message.parse" },
  },
  { event: "consistency.renew.exhausted", code: "40P01", attempts: 3 },
  {
    ...message,
    event: "api.error",
    status: 500,
    requestId: id(203),
    subjectId: id(102),
    code: "ECONNRESET",
  },
  { event: "runtime.error" },
].map(
  (item, i) =>
    ({
      ...item,
      eventId: id(i + 1),
      occurredAt: at([1, 1.01, 5, 12, 22, 22.5, 35, 48][i]),
    }) as IDiagnosticEvent,
);
function SubjectPreview({ subject }: { subject: string }) {
  const identity =
    subject === id(101) ? "member@example.test" : "editor@example.test";
  return (
    <section className="space-y-6 p-6">
      <h2 className="text-xl font-semibold">Subject</h2>
      <FormRelations
        id={subject}
        name="subject"
        module="rbac"
        language="en"
        sections={[
          {
            id: "identities",
            title: "Identities",
            content: <div className="text-sm">{identity}</div>,
          },
          {
            id: "roles",
            title: "Roles",
            content: <div className="text-sm">Member</div>,
          },
        ]}
      >
        <p className="break-all text-sm">{subject}</p>
      </FormRelations>
    </section>
  );
}
export function LogPreview({
  mode,
}: {
  mode: NonNullable<IComponentProps["logState"]>;
}) {
  const [state, set] = useState<ILogView>(
    mode === "expired"
      ? { ...initialLogView, selected: id(1) }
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
    if (!record) return null;
    const related = all
      .filter((e) => e.requestId && e.requestId === record?.requestId)
      .map((e) => ({ ...e, summary: diagnosticSummary(e) }));
    return (
      <DiagnosticSheet
        key={eventId}
        id={eventId}
        onClose={close}
        onExit={exit}
        parent={parent}
        result={
          mode === "expired"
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
          set(filterById(key, value));
        }}
        renderSubject={(subject) => <SubjectPreview subject={subject} />}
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
    <main
      data-ds-page="host.page.admin-settings"
      data-module="host"
      data-model="page"
      data-variant="admin-settings"
      className="mx-auto max-w-7xl bg-background p-4 md:p-6"
    >
      <Diagnostics
        state={state}
        onChange={set}
        onRetry={() => set(initialLogView)}
        summary={
          mode === "unavailable"
            ? { error: { status: 503 } }
            : {
                data: {
                  serverTime: until,
                  until,
                  total: events.length,
                  bins,
                  routes,
                  facets,
                  startedAt: at(3000),
                  lastDeliveryAt: until,
                },
              }
        }
        page={{ data: { serverTime: until, until, events } }}
        detail={state.selected && detail(state.selected, exit)}
      />
    </main>
  );
}

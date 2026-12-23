"use client";
import { useState, type ReactNode } from "react";
import { ChevronRight, ChevronDown, X } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@sps/shared-ui-shadcn/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuItem,
} from "@sps/shared-ui-shadcn/dropdown-menu";
import {
  AdminInitialRelations,
  AdminRecordPath,
  FormRelations,
  type IRelationSection,
} from "../form/relations";
import {
  diagnosticSummary,
  diagnosticCode,
  type IDiagnosticDetail,
  type IDiagnosticEvent,
} from "@sps/shared-utils/diagnostics";
import { compact } from "./Filters";
import { utcDate, utcTime } from "./Chart";
import { Status } from "./Status";
import type { IDetailProps } from "./interface";

function Field({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === "") return null;
  return (
    <div className="grid items-baseline gap-0.5 text-xs @md:grid-cols-[8rem_minmax(0,1fr)] @md:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
function guidance(event: IDiagnosticEvent) {
  if (event.event === "api.telegram.unavailable")
    return "Check the API error with this request ID and verify Telegram delivery separately.";
  if (event.event === "consistency.renew.exhausted")
    return "Check PostgreSQL for deadlocks during subscription renewal.";
  if (event.reason === "invalid_json")
    return "Check the JSON in the data field before submitting the form again.";
  if (event.status === 403)
    return event.actor === "anonymous"
      ? "Check whether this route requires a session."
      : "Check the caller’s roles and permissions for this method and route.";
  if (diagnosticCode(event) === "ETIMEDOUT")
    return event.operation?.stage === "message.persist"
      ? "Check whether the message was saved before retrying. The stage shows where the request was last observed."
      : "Check the timeout for the failing call and compare events with this request ID.";
  if (diagnosticCode(event) === "ECONNREFUSED")
    return "Check that the service called by this handler is listening.";
  if (event.locations?.some((l) => l.frames.length))
    return "Inspect the first application frame in Locations and compare it with the deployed build.";
  return undefined;
}

function IdActions({
  data,
  onFilter,
}: {
  data: IDiagnosticDetail;
  onFilter: IDetailProps["onFilter"];
}) {
  const { record, requestCount, subjectCount } = data;
  const actions: { label: string; count: number; run: () => void }[] = [];
  const { requestId, subjectId } = record;
  if (requestId && requestCount > 1)
    actions.push({
      label: "Same request ID",
      count: requestCount,
      run: () => onFilter("requestId", requestId),
    });
  if (record.actor === "subject" && subjectId && subjectCount > 1)
    actions.push({
      label: "Same subject ID",
      count: subjectCount,
      run: () => onFilter("subjectId", subjectId),
    });
  if (!actions.length) return null;
  const style = compact + " h-7 rounded-md";
  if (actions.length === 1)
    return (
      <Button
        type="button"
        className={style}
        variant="outline"
        onClick={actions[0].run}
      >
        {actions[0].label} ({actions[0].count})
      </Button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" className={style} variant="outline">
          Filter by ID <ChevronDown size={14} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          14 days · Includes this event
        </DropdownMenuLabel>
        {actions.map((a) => (
          <DropdownMenuItem
            key={a.label}
            onSelect={a.run}
            className="justify-between text-xs"
          >
            {a.label}
            <span className="text-muted-foreground">{a.count} events</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const panelStyle =
  "flex h-full w-full max-w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[34rem]";
const topBar =
  "flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-1 border-b border-border bg-background px-3 py-2 text-xs sm:px-5";
const crumbs =
  "flex flex-wrap items-center gap-1 [&_button]:h-7 [&_button]:w-auto [&_button]:px-1 [&_button]:text-xs [&_button]:text-muted-foreground [&_svg]:size-3";
const closeButton = (
  <SheetClose asChild>
    <Button
      type="button"
      aria-label="Close"
      variant="ghost"
      size="icon"
      className="size-8 pointer-coarse:size-11"
    >
      <X size={16} />
    </Button>
  </SheetClose>
);
const tabs =
  "px-6 pt-6 pb-5 [&_[role=tablist]]:h-auto [&_[role=tablist]]:gap-1 [&_[role=tablist]]:rounded-lg [&_[role=tablist]]:border-0 [&_[role=tablist]]:bg-muted [&_[role=tablist]]:p-[3px] [&_[role=tab]]:rounded-md [&_[role=tab]]:px-2 [&_[role=tab]]:py-1 [&_[role=tab]]:text-xs [&_[role=tab]]:text-muted-foreground [&_[role=tab][data-state=active]]:bg-primary [&_[role=tab][data-state=active]]:font-semibold [&_[role=tab][data-state=active]]:text-primary-foreground [&_[role=tab]_span]:border-0 [&_[role=tab]_span]:bg-background [&_[role=tab]_span]:text-xs [&_[role=tab]_span]:text-foreground [&_[role=tabpanel]]:pt-4 [&_[role=tabpanel]_[role=tabpanel]]:border-border [&_[role=tabpanel]_[role=tabpanel]]:bg-background [&_[role=tabpanel]_[role=tabpanel]]:p-3 [&_.-mx-6]:bg-background pointer-coarse:[&_[role=tab]]:min-h-11";
function Details({
  data,
  openSubject,
  openRelated,
}: {
  data: IDiagnosticDetail;
  openSubject: () => void;
  openRelated: (id: string) => void;
}) {
  const { record: e, related } = data;
  const formSections: IRelationSection[] = [],
    sections: IRelationSection[] = [];
  const ids = Object.entries(e.ids ?? {});
  const firstFrame = e.locations?.find((g) => g.frames.length)?.frames[0];
  const op = e.operation;
  const hint = guidance(e);
  const subject = e.actor === "subject" && e.subjectId;
  const caller = subject ? (
    <Button
      type="button"
      aria-label={"Open RBAC subject " + subject}
      variant="outline"
      size="sm"
      onClick={openSubject}
      className="h-auto min-h-6 w-auto max-w-full whitespace-normal break-all rounded-md px-1.5 py-0.5 text-left text-xs font-normal pointer-coarse:min-h-11"
    >
      {subject}
    </Button>
  ) : e.actor === "anonymous" ? (
    "Anonymous"
  ) : e.actor === "operator" ? (
    "Operator"
  ) : e.actor === "unverified" ? (
    "Unverified caller"
  ) : undefined;
  if (
    e.traceId ||
    e.parentRequestId ||
    e.downstreamRequestId ||
    ids.length ||
    op?.attachmentCount != null
  )
    formSections.push({
      id: "context",
      title: "Context",
      content: (
        <div className="space-y-4">
          <dl className="space-y-2">
            <Field label="Request ID">{e.requestId}</Field>
            <Field label="Trace ID">{e.traceId}</Field>
            <Field label="Parent request">{e.parentRequestId}</Field>
            <Field label="Downstream request">{e.downstreamRequestId}</Field>
          </dl>
          {!!ids.length && (
            <>
              <h3 className="text-sm font-semibold">Route parameters</h3>
              <dl className="space-y-2">
                {ids.map(([key, value]) => (
                  <Field key={key} label={":" + key}>
                    {value}
                  </Field>
                ))}
              </dl>
            </>
          )}
          {op?.attachmentCount != null && (
            <>
              <h3 className="text-sm font-semibold">Attachments</h3>
              <dl className="space-y-2">
                <Field label="Count">{op.attachmentCount}</Field>
                <Field label="Total size">
                  {op.attachmentBytes != null
                    ? op.attachmentBytes.toLocaleString("en-US") + " bytes"
                    : undefined}
                </Field>
                <Field label="File types">
                  {op.attachmentTypes?.join(", ")}
                </Field>
              </dl>
            </>
          )}
        </div>
      ),
    });
  if (firstFrame)
    formSections.push({
      id: "locations",
      title: "Locations",
      content: (
        <div className="space-y-4">
          {e.locations?.map(
            (location, i) =>
              location.frames.length > 0 && (
                <div key={i}>
                  <h3 className="mb-2 text-sm font-medium">
                    {i === 0 ? "Error" : "Cause " + i}
                    {location.code && " · " + location.code}
                  </h3>
                  <ol className="list-decimal space-y-1 rounded-lg bg-muted py-2 pr-2 pl-8 font-mono text-xs [overflow-wrap:anywhere]">
                    {location.frames.map((frame, j) => (
                      <li key={j}>{frame}</li>
                    ))}
                  </ol>
                </div>
              ),
          )}
        </div>
      ),
    });
  formSections.push({
    id: "json",
    title: "JSON",
    content: (
      <pre className="whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-xs [overflow-wrap:anywhere]">
        {JSON.stringify(e, null, 2)}
      </pre>
    ),
  });
  if (subject)
    sections.push({
      id: "subject",
      title: "Subject",
      content: (
        <div className="space-y-1">
          <h3 className="text-xs text-muted-foreground">Requested by</h3>
          {caller}
        </div>
      ),
    });
  if (related.length > 1)
    sections.push({
      id: "request",
      title: "Same request ID",
      content: (
        <section className="@container">
          <h3 className="mb-2 text-sm font-semibold">
            Events with the same request ID
          </h3>
          {related.length < data.requestCount && (
            <p className="mb-2 text-xs text-muted-foreground">
              Showing {related.length} of {data.requestCount} events. Filter by
              request ID for all matches.
            </p>
          )}
          <ol>
            {related.map((r) => {
              const current = e.eventId === r.eventId;
              return (
                <li key={r.eventId}>
                  <button
                    type="button"
                    aria-current={current || undefined}
                    disabled={current}
                    onClick={() => openRelated(r.eventId)}
                    className="grid h-6 w-full grid-cols-[5.5rem_minmax(0,1fr)_1rem] items-center gap-2 whitespace-nowrap rounded text-left text-xs enabled:hover:bg-muted disabled:font-semibold @[435px]:grid-cols-[5.5rem_9rem_minmax(0,1fr)_1rem] pointer-coarse:min-h-11"
                  >
                    <time className="tabular-nums">
                      {r.occurredAt.slice(11, 23)}
                    </time>
                    <span
                      className="truncate"
                      title={r.event + " · " + r.summary}
                    >
                      {r.event}
                    </span>
                    <span
                      className="hidden truncate @[435px]:block"
                      title={r.summary}
                    >
                      {r.summary}
                    </span>
                    {!current && <ChevronRight size={14} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ),
    });
  return (
    <div className={tabs}>
      <FormRelations
        module="host"
        name="error-event"
        id={e.eventId}
        language="en"
        sections={sections}
        formSections={formSections}
      >
        <dl className="space-y-2.5">
          {e.status != null && (
            <Field label="HTTP status">
              <Status value={e.status} /> {e.category}
            </Field>
          )}
          <Field label="Error code">{diagnosticCode(e)}</Field>
          <Field label="Reason">{e.reason}</Field>
          <Field label="Attempts">{e.attempts}</Field>
          <Field label="Last recorded stage">{op?.stage}</Field>
          <Field label="Time to error">
            {e.elapsedMs == null ? undefined : e.elapsedMs + " ms"}
          </Field>
          <Field label="Route template">
            {e.route
              ? [e.method, e.route].filter(Boolean).join(" ")
              : undefined}
          </Field>
          <Field label="Request ID">{e.requestId}</Field>
          <Field label="Requested by">{caller}</Field>
          <Field label="Event ID">{e.eventId}</Field>
          {firstFrame && (
            <Field label="First location">
              <span title={firstFrame}>
                {firstFrame.split("/").length > 4
                  ? "…/" + firstFrame.split("/").slice(-3).join("/")
                  : firstFrame}
              </span>
            </Field>
          )}
          <Field label="Expires at">
            {new Date(Date.parse(e.occurredAt) + 14 * 86400000)
              .toISOString()
              .replace("T", " ")
              .slice(0, 19)}{" "}
            UTC
          </Field>
        </dl>
        {hint && (
          <aside className="mt-5 space-y-1 rounded-lg bg-muted p-3 text-xs">
            <h3 className="font-semibold">Suggested check</h3>
            <p>{hint}</p>
          </aside>
        )}
      </FormRelations>
    </div>
  );
}

export function DiagnosticSheet({
  id,
  result,
  onClose,
  onFilter,
  renderSubject,
  linked,
  onRelated,
  onExit,
  parent,
}: IDetailProps) {
  const [subject, setSubject] = useState(false);

  const { data } = result;
  const e = data?.record;
  const actor = e?.actor === "subject" ? e.subjectId : undefined;
  const title = e ? diagnosticSummary(e) : "Error event";
  const logs = (
    <Button type="button" variant="ghost" onClick={onExit}>
      Logs
    </Button>
  );
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        overlayClassName="bg-foreground/15"
        showCloseButton={false}
        className={panelStyle}
        lang="en"
        onOpenAutoFocus={(ev) => {
          ev.preventDefault();
          (ev.currentTarget as HTMLElement)?.focus({ preventScroll: true });
        }}
      >
        <div className={topBar}>
          <nav className={crumbs} aria-label="Record path">
            {logs}
            <ChevronRight />
            {parent && (
              <>
                <Button type="button" variant="ghost" onClick={onClose}>
                  Event
                </Button>
                <ChevronRight />
              </>
            )}
            <span>{parent ? "Linked event" : "Event"}</span>
          </nav>
          <div className="flex items-center gap-1">
            {data && <IdActions data={data} onFilter={onFilter} />}
            {closeButton}
          </div>
        </div>
        <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <header className="px-6 pt-4">
            <SheetTitle className="text-xl tracking-tight">{title}</SheetTitle>
            <SheetDescription className="mt-1 break-words text-xs">
              {e ? (
                <>
                  {e.event} ·{" "}
                  <span className="inline-block">
                    {utcDate(e.occurredAt)} · {utcTime(e.occurredAt)} UTC
                  </span>
                </>
              ) : (
                id
              )}
            </SheetDescription>
          </header>
          {result.error && data && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 px-6 pt-2 text-xs"
            >
              Could not refresh this event. Showing the last available details.
              {result.refetch && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void result.refetch?.()}
                >
                  Retry
                </Button>
              )}
            </div>
          )}
          {result.error && !data ? (
            <p role="alert" className="p-6 text-sm">
              {result.error.status === 404
                ? "Event unavailable. The log retains events for 14 days."
                : result.error.status === 403 || result.error.status === 401
                  ? "Administrator access required."
                  : "Unable to load event."}
            </p>
          ) : data ? (
            <Details
              data={data}
              openSubject={() => setSubject(true)}
              openRelated={(next) =>
                next === parent ? onClose() : onRelated(next)
              }
            />
          ) : (
            <p role="status" className="p-6 text-sm">
              Loading event…
            </p>
          )}
        </div>
        {data && linked}
        {subject && actor && (
          <Sheet open onOpenChange={setSubject}>
            <SheetContent
              side="right"
              overlayClassName="bg-foreground/15"
              showCloseButton={false}
              className={panelStyle + " sm:max-w-3xl"}
              lang="en"
            >
              <SheetTitle className="sr-only">Subject</SheetTitle>
              <SheetDescription className="sr-only">{actor}</SheetDescription>
              <div className={topBar}>
                <nav className={crumbs} aria-label="Record path">
                  {logs}
                  <ChevronRight />
                  {parent && (
                    <>
                      <Button type="button" variant="ghost" onClick={onClose}>
                        Event
                      </Button>
                      <ChevronRight />
                    </>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setSubject(false)}
                  >
                    {parent ? "Linked event" : "Event"}
                  </Button>
                  <ChevronRight />
                  Subject
                </nav>
                {closeButton}
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <AdminRecordPath.Provider
                  value={{
                    current: "Subject",
                    parents: [
                      { label: "Logs", select: onExit },
                      ...(parent ? [{ label: "Event", select: onClose }] : []),
                      {
                        label: parent ? "Linked event" : "Event",
                        select: () => setSubject(false),
                      },
                    ],
                  }}
                >
                  <AdminInitialRelations.Provider
                    value={{ module: "rbac", name: "subject", id: actor }}
                  >
                    {renderSubject(actor)}
                  </AdminInitialRelations.Provider>
                </AdminRecordPath.Provider>
              </div>
            </SheetContent>
          </Sheet>
        )}
      </SheetContent>
    </Sheet>
  );
}

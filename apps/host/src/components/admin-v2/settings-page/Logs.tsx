"use client";

import { useEffect, useState } from "react";
import {
  diagnosticIdSchema as rbacModuleSubjectDiagnosticIdSchema,
  diagnosticSearchParams as rbacModuleSubjectDiagnosticSearchParams,
  parseDiagnosticQuery as rbacModuleSubjectParseDiagnosticQuery,
} from "@sps/rbac/models/subject/sdk/model";
import {
  api as rbacModuleSubjectApi,
  Provider as RbacModuleSubjectProvider,
} from "@sps/rbac/models/subject/sdk/client";
import { AdminV2Subject } from "@sps/rbac/frontend/component";
import {
  Diagnostics,
  DiagnosticSheet,
  filterDiagnosticById,
  initialLogView,
  type ILogView,
} from "@sps/shared-frontend-components";

interface IEventProps {
  id: string;
  onExit: () => void;
  onFilter: (field: "requestId" | "subjectId", query: string) => void;
  parent?: { id: string; close: () => void; select: (id: string) => void };
}

function EventPanel({ id, onExit, onFilter, parent }: IEventProps) {
  const result = rbacModuleSubjectApi.diagnosticEvent(id);
  const [linked, setLinked] = useState<string>();
  return (
    <DiagnosticSheet
      id={id}
      result={result}
      onFilter={onFilter}
      onClose={parent?.close ?? onExit}
      onExit={onExit}
      parent={parent?.id}
      onRelated={parent?.select ?? setLinked}
      linked={
        linked && (
          <EventPanel
            key={linked}
            id={linked}
            onExit={onExit}
            onFilter={onFilter}
            parent={{
              id,
              close: () => setLinked(undefined),
              select: setLinked,
            }}
          />
        )
      }
      renderSubject={(subjectId) => (
        <AdminV2Subject
          language="en"
          isServer={false}
          variant="admin-v2-form"
          data={{ id: subjectId }}
        />
      )}
    />
  );
}

// Keep filters and identifiers in the fragment, outside the Host request.
// A shared link starts on the first page of the selected time window.
function readLogView(): ILogView {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const view = params.get("view") === "routes" ? "routes" : "events";
  const explicitPeriod = params.get("explicit") === "1";
  const selected = rbacModuleSubjectDiagnosticIdSchema.safeParse(
    params.get("eventId"),
  );
  for (const key of ["view", "explicit", "eventId", "cursor", "limit"]) {
    params.delete(key);
  }
  const query = rbacModuleSubjectParseDiagnosticQuery(params);
  if (!query) return initialLogView;
  return {
    query,
    view,
    explicitPeriod,
    cursors: [],
    selected: view === "events" && selected.success ? selected.data : undefined,
  };
}

function logFragment(state: ILogView) {
  const params = rbacModuleSubjectDiagnosticSearchParams(state.query);
  params.delete("cursor");
  params.delete("limit");
  if (state.view === "routes") params.set("view", state.view);
  if (state.explicitPeriod) params.set("explicit", "1");
  if (state.selected) params.set("eventId", state.selected);
  return "#" + params.toString();
}

function LogReader({
  state,
  onChange,
}: {
  state: ILogView;
  onChange: (view: ILogView) => void;
}) {
  const { query, view, selected } = state;
  // Only the active reader owns its cursor. Freeze the same end time for both responses.
  const page = rbacModuleSubjectApi.diagnosticEvents(
    view === "events" ? query : null,
  );
  const summary = rbacModuleSubjectApi.diagnosticSummary(
    view === "routes"
      ? query
      : page.data
        ? { ...query, cursor: undefined, until: page.data.until }
        : null,
  );
  function retry() {
    if (view === "events" && (page.error || !summary.error)) {
      void page.refetch();
    }
    if (view === "routes" || summary.error) {
      void summary.refetch();
    }
  }
  return (
    <Diagnostics
      state={state}
      onChange={onChange}
      onRetry={retry}
      summary={summary}
      page={page}
      detail={
        selected &&
        page.data && (
          <EventPanel
            key={selected}
            id={selected}
            onExit={() => onChange({ ...state, selected: undefined })}
            onFilter={(key, value) =>
              onChange(filterDiagnosticById(key, value))
            }
          />
        )
      }
    />
  );
}

export function Logs() {
  const [state, setState] = useState<ILogView>();
  useEffect(() => {
    const restore = () => setState(readLogView());
    restore();
    window.addEventListener("hashchange", restore);
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("hashchange", restore);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  function navigate(next: ILogView) {
    const fragment = logFragment(next);
    if (window.location.hash !== fragment) {
      window.history.pushState(null, "", fragment);
    }
    setState(next);
  }
  if (!state) return null;
  return (
    <RbacModuleSubjectProvider>
      <LogReader state={state} onChange={navigate} />
    </RbacModuleSubjectProvider>
  );
}

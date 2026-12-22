"use client";

import { useState } from "react";
import {
  api as rbacModuleSubjectApi,
  Provider,
} from "@sps/rbac/models/subject/sdk/client";
import { AdminV2Subject } from "@sps/rbac/frontend/component";
import {
  Diagnostics,
  DiagnosticSheet,
  filterById,
  initialLogView,
  type ILogView,
} from "@sps/shared-frontend-components/singlepage/admin-v2/diagnostics";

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

function LogReader() {
  const [state, setState] = useState<ILogView>(initialLogView);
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
    if (view === "routes" || summary.error) void summary.refetch();
    else void page.refetch();
  }
  return (
    <Diagnostics
      state={state}
      onChange={setState}
      onRetry={retry}
      summary={summary}
      page={page}
      detail={
        selected &&
        page.data && (
          <EventPanel
            key={selected}
            id={selected}
            onExit={() =>
              setState((current) => ({ ...current, selected: undefined }))
            }
            onFilter={(key, value) => setState(filterById(key, value))}
          />
        )
      }
    />
  );
}

export function Logs() {
  return (
    <Provider>
      <LogReader />
    </Provider>
  );
}

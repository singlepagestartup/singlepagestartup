import { Choice } from "../../../../shared/select";

import { Kanban, List, Search } from "lucide-react";
import { fieldClass } from "../../../shared/workflow-ui";
import {
  taskStateLabels,
  type WorkflowFixture,
  type Workflow,
} from "../../../shared/workflows";

export type ViewMode = "board" | "table";

export interface Filters {
  workflow: string;
  assignee: string;
  state: string;
  search: string;
  view: ViewMode;
}

interface TaskFiltersProps {
  filters: Filters;
  fixture: WorkflowFixture;
  workflows: Workflow[];
  current: Workflow;
  onChange: (change: Partial<Filters>) => void;
}

export function TaskFilters({
  filters,
  fixture,
  workflows,
  current,
  onChange,
}: TaskFiltersProps) {
  const shopWorkflows = workflows.filter(
    (workflow) => workflow.shopId === current.shopId,
  );

  return (
    <div className="grid gap-3 rounded-xl border border-border bg-card p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full min-w-0 sm:max-w-md sm:flex-1">
          <span className="sr-only">Поиск задач</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            className={`${fieldClass} ps-10`}
            placeholder="Название, клиент, номер задачи"
            value={filters.search}
            onChange={(event) =>
              onChange({ search: event.currentTarget.value })
            }
          />
        </label>
        <div
          role="group"
          aria-label="Представление задач"
          className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/65 p-1"
        >
          <button
            type="button"
            aria-pressed={filters.view === "board"}
            onClick={() => onChange({ view: "board" })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
          >
            <Kanban aria-hidden="true" className="size-4" /> Канбан
          </button>
          <button
            type="button"
            aria-pressed={filters.view === "table"}
            onClick={() => onChange({ view: "table" })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
          >
            <List aria-hidden="true" className="size-4" /> Таблица
          </button>
        </div>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <Choice
          search
          label="Воронка"
          value={current.id}
          options={shopWorkflows.map((w) => [w.id, w.title])}
          onChange={(workflow) => onChange({ workflow })}
        />
        <Choice
          search
          label="Исполнитель"
          value={filters.assignee}
          options={[
            ["", "Все исполнители"],
            ...fixture.people.map((p) => [p.id, p.name] as const),
          ]}
          onChange={(assignee) => onChange({ assignee })}
        />
        <Choice
          label="Состояние"
          value={filters.state}
          options={[["", "Все состояния"], ...Object.entries(taskStateLabels)]}
          onChange={(state) => onChange({ state })}
        />
      </div>
    </div>
  );
}

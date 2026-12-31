import type { Filters } from "./TaskFilters";
import type { WorkflowFixture, WorkflowTask } from "../../../shared/workflows";

export const variant = "workflow-workspace";

export type WorkspaceScenario =
  "default" | "waiting" | "conflict" | "empty" | "error" | "forbidden";

export interface IComponentProps {
  variant?: typeof variant;
  fixture: WorkflowFixture;
  scenario?: WorkspaceScenario;
  store?: {
    filters: Filters;
    onFilters: (filters: Filters) => void;
    onTasks: (change: (tasks: WorkflowTask[]) => WorkflowTask[]) => void;
    onOpen: (id: string) => void;
    onCreate: () => void;
  };
}

export interface IComponentPropsExtended extends IComponentProps {}

import type {
  WorkflowPerson,
  Workflow,
  WorkflowTask,
} from "../../../shared/workflows";

export const variant = "task-detail";

export interface IComponentProps {
  variant?: typeof variant;
  task: WorkflowTask;
  workflow: Workflow;
  people: WorkflowPerson[];
  audience?: "manager" | "customer";
  canReadConversation?: boolean;
  language?: "en" | "ru";
  onOrder?: () => void;
  onEmployee?: (id: string) => void;
  onEdit?: () => void;
  onRelated?: (id: string) => void;
  onMessage?: (message: NonNullable<WorkflowTask["messages"]>[number]) => void;
  onAssign?: (assigneeId: string) => void;
}

export interface IComponentPropsExtended extends IComponentProps {}

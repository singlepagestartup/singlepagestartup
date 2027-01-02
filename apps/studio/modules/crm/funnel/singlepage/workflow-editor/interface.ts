import type { Workflow, WorkflowPerson } from "../../../shared/workflows";

export const variant = "workflow-editor";

export interface IComponentProps {
  variant?: typeof variant;
  initialWorkflow: Workflow;
  people: WorkflowPerson[];
  language?: string;
  onCancel?: () => void;
  onSave?: (draft: Workflow) => void;
}

export interface IComponentPropsExtended extends IComponentProps {}

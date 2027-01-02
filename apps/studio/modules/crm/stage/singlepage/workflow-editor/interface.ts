import type { WorkflowPerson, WorkflowStage } from "../../../shared/workflows";
export const variant = "workflow-editor" as const;
export interface IComponentProps {
  people: WorkflowPerson[];
  stage: WorkflowStage;
  stages: WorkflowStage[];
  newEmployeeHref: string;
  language: string;
  onChange: (change: Partial<WorkflowStage>) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

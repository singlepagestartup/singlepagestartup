import type { WorkflowTask } from "../../../shared/workflows";
export const variant = "store-list" as const;
export interface IComponentProps {
  en: boolean;
  tasks: WorkflowTask[];
  source: "employee" | "order";
  onSelect: (id: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

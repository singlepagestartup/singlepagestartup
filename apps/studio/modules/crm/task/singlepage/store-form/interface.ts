import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
import type { WorkflowTask } from "../../../shared/workflows";
export const variant = "store-form" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "en" | "update" | "navigate"
> {
  original?: WorkflowTask;
  onSaved: (task: WorkflowTask) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

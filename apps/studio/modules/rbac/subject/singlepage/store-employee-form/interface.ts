import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
import type { WorkflowPerson } from "../../../../crm/shared/workflows";
export const variant = "store-employee-form" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "en" | "navigate" | "update"
> {
  original?: WorkflowPerson;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

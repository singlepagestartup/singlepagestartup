import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-employee-overview" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "en" | "id" | "navigate" | "update"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

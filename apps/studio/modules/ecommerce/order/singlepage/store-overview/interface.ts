import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-overview" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "id" | "en" | "navigate" | "update"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

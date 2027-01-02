import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-customer-list" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "en" | "navigate"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

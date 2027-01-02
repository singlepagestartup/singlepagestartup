import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-customer-overview" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "en" | "id" | "navigate"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

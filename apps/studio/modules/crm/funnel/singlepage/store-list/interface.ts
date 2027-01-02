import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-list" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "navigate" | "en"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

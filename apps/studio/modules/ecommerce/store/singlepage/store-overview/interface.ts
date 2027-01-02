import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export const variant = "store-overview" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "navigate" | "en"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
import type { Offer } from "../../../store/shared/catalog";
export const variant = "store-overview" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "companies" | "en" | "navigate"
> {
  item: Offer;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

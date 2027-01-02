import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
import type { Offer } from "../../../store/shared/catalog";
export const variant = "store-form" as const;
export interface IComponentProps extends Pick<
  IStoreProps,
  "data" | "companies" | "en" | "update" | "navigate"
> {
  original?: Offer;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

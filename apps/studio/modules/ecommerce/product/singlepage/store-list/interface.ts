import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
import type { Offer } from "../../../store/shared/catalog";
import type { ReactNode } from "react";
export const variant = "store-list" as const;
export interface IComponentProps {
  items: Offer[];
  en: boolean;
  navigate: IStoreProps["navigate"];
  action?: ReactNode;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

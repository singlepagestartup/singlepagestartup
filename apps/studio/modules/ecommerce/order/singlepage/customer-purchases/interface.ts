import type { IOrder } from "../customer-list/interface";
export const variant = "customer-purchases" as const;
export interface IComponentProps {
  orders: IOrder[];
  language?: "en" | "ru";
  orderHrefs?: Record<string, string>;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

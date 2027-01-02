import type { ReactNode } from "react";
import type { IOrder } from "../customer-list/interface";
export const variant = "customer-overview" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "ru" | "en";
  order?: IOrder;
  discussion?: ReactNode;
  result?: { name: string; savedToKnowledge: boolean; onChange: () => void };
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { ReactNode } from "react";
import type { StoreSection } from "../../shared/sections";
export const variant = "store-header" as const;
export interface IComponentProps {
  language: "en" | "ru";
  title: string;
  storeId?: string;
  section: StoreSection;
  onNavigate?: (section: Exclude<StoreSection, "wallets">) => void;
  children?: ReactNode;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { ReactNode } from "react";
import type { Category } from "../../../store/shared/catalog";
export const variant = "store-overview" as const;
export interface IComponentProps {
  en: boolean;
  item: Category;
  onEdit: () => void;
  gallery?: ReactNode;
  related?: ReactNode;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

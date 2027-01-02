import type { ReactNode } from "react";
import type { AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-overview" as const;
export interface IComponentProps {
  en: boolean;
  item: AttributeKey;
  onEdit: () => void;
  related?: ReactNode;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

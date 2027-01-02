import type { ReactNode } from "react";
import type { Attribute, AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-overview" as const;
export interface IComponentProps {
  en: boolean;
  item: Attribute;
  onEdit: () => void;
  attributeKey?: AttributeKey;
  related?: ReactNode;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { Attribute } from "../../../store/shared/catalog";
export const variant = "store-values" as const;
export interface IComponentProps {
  en: boolean;
  items: Attribute[];
  onSelect: (id: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

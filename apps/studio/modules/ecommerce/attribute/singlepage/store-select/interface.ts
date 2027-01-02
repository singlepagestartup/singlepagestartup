import type { Attribute, AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-select" as const;
export interface IComponentProps {
  items: Attribute[];
  en: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  onCreate: () => void;
  keys: AttributeKey[];
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-select" as const;
export interface IComponentProps {
  items: AttributeKey[];
  en: boolean;
  value: string;
  onChange: (id: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

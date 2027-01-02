import type { AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-list" as const;
export interface IComponentProps {
  variant?: typeof variant;
  items: AttributeKey[];
  en: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
}
export interface IComponentPropsExtended extends IComponentProps {}

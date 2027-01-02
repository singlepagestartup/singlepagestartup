import type { Category, Offer } from "../../../store/shared/catalog";
export const variant = "store-list" as const;
export interface IComponentProps {
  variant?: typeof variant;
  items: Category[];
  offers: Offer[];
  en: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { Category } from "../../../store/shared/catalog";
export const variant = "store-select" as const;
export interface IComponentProps {
  items: Category[];
  en: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  onCreate: () => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

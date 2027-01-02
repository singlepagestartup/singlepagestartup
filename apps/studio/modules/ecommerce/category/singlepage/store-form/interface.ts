import type { CatalogFormProps } from "../../../store/shared/Records";
import type { Category, Offer } from "../../../store/shared/catalog";
export const variant = "store-form" as const;
export interface IComponentProps extends CatalogFormProps {
  initial?: Category;
  offers?: Offer[];
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

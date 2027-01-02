import type { CatalogFormProps } from "../../../store/shared/Records";
import type { Attribute } from "../../../store/shared/catalog";
export const variant = "store-form" as const;
export interface IComponentProps extends CatalogFormProps {
  initial?: Attribute;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

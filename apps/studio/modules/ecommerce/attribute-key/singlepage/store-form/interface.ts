import type { CatalogFormProps } from "../../../store/shared/Records";
import type { AttributeKey } from "../../../store/shared/catalog";
export const variant = "store-form" as const;
export interface IComponentProps extends CatalogFormProps {
  initial?: AttributeKey;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}

import type { ProductCardProps } from "../card/interface";
export const variant = "overview-purchase";
export interface ProductOverviewPurchaseProps {
  variant?: typeof variant;
  product: ProductCardProps;
}
export interface IComponentProps extends Partial<ProductOverviewPurchaseProps> {}
export interface IComponentPropsExtended extends IComponentProps {}

import type {
  IComponentProps,
  ProductOverviewPurchaseProps,
} from "./interface";
import { ProductCard } from "../card/Component";
import { defaultProductOverviewDefaultProps } from "../overview-default/fixtures";
export type { ProductOverviewPurchaseProps } from "./interface";
export const defaultProductOverviewPurchaseProps: ProductOverviewPurchaseProps =
  { product: defaultProductOverviewDefaultProps.product };
export function ProductOverviewPurchase({
  product = defaultProductOverviewPurchaseProps.product,
}: IComponentProps = {}) {
  return (
    <section
      id="product-purchase"
      aria-label="Purchase"
      data-module="ecommerce"
      data-model="product"
      data-id={product.id}
      data-variant="overview-purchase"
      data-ds-block="ecommerce.product.overview-purchase"
      data-ds-layer="singlepage"
    >
      <ProductCard
        {...product}
        variant="card"
        purchaseOnly
        showMedia={false}
        attributes={[]}
      />
    </section>
  );
}

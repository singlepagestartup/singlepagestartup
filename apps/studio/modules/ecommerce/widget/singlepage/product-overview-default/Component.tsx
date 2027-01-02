import type { IComponentProps } from "./interface";
import {
  Component as Product,
  defaultProductOverviewDefaultProps,
  type ProductOverviewDefaultProps,
} from "../../../product/index";

export { defaultProductOverviewDefaultProps };
export type { ProductOverviewDefaultProps };

export function ProductOverviewDefaultWidget(props: IComponentProps = {}) {
  return (
    <div
      data-ds-block="ecommerce.widget.product-overview-default"
      data-ds-imports="ecommerce.product.overview-default"
      data-ds-layer="singlepage"
      data-module="ecommerce"
      data-model="widget"
      data-variant={props.variant ?? "product-overview-default"}
    >
      <Product
        variant="overview-default"
        product={props.product ?? defaultProductOverviewDefaultProps.product}
        gallery={props.gallery ?? defaultProductOverviewDefaultProps.gallery}
        widgets={props.widgets ?? defaultProductOverviewDefaultProps.widgets}
        purchase={props.purchase}
      />
    </div>
  );
}

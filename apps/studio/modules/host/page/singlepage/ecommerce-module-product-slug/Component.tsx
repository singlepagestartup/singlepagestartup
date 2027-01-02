import { type IComponentProps } from "./interface";
import { EcommerceCartFlowDefault as ClientComponent } from "./ClientComponent";
import {
  defaultProductOverviewDefaultProps,
  orderProductOverview,
  depositOverview,
  serviceOverview,
} from "../../../../ecommerce/product";
import { Deposit } from "./Deposit";

export type { IComponentVariantProps } from "./interface";

export function EcommerceCartFlowDefault({
  productSlug,
  language,
  empty,
  unavailable,
  state,
  longValues,
}: IComponentProps = {}) {
  if (productSlug === depositOverview.product.slug)
    return (
      <Deposit
        key={JSON.stringify([language, empty, longValues, unavailable, state])}
        language={language}
        empty={empty}
        unavailable={unavailable}
        state={state}
        longValues={longValues}
      />
    );
  const overview =
    productSlug === serviceOverview.product.slug
      ? serviceOverview
      : (orderProductOverview(productSlug, language ?? "en") ??
        defaultProductOverviewDefaultProps);
  return <ClientComponent key={overview.product.id} overview={overview} />;
}

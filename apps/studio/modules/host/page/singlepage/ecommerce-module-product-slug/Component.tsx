import { type IComponentProps } from "./interface";
import { EcommerceCartFlowDefault as ClientComponent } from "./ClientComponent";
import {
  defaultProductOverviewDefaultProps,
  depositOverview,
  serviceOverview,
} from "../../../../ecommerce/product";
import { Deposit } from "./Deposit";

export type { IComponentVariantProps } from "./interface";

export function EcommerceCartFlowDefault({
  productSlug,
  language,
  multipleOffers,
  empty,
  unavailable,
  state,
  longValues,
}: IComponentProps = {}) {
  if (productSlug === depositOverview.product.slug)
    return (
      <Deposit
        language={language}
        multipleOffers={multipleOffers}
        empty={empty}
        unavailable={unavailable}
        state={state}
        longValues={longValues}
      />
    );
  const overview =
    productSlug === serviceOverview.product.slug
      ? serviceOverview
      : defaultProductOverviewDefaultProps;
  return <ClientComponent key={overview.product.id} overview={overview} />;
}

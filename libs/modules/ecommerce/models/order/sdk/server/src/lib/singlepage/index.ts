import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/ecommerce/models/order/sdk/model";
import {
  action as checkoutAttributes,
  type IProps as ICheckoutAttributesProps,
  type IResult as ICheckoutAttributesResult,
} from "./checkout-attributes";
import {
  action as checkoutAttributesByCurrency,
  type IProps as ICheckoutAttributesByCurrencyProps,
  type IResult as ICheckoutAttributesByCurrencyResult,
} from "./checkout-attributes-by-currency";
import {
  action as clearOldOrders,
  type IProps as IChearOldOrdersProps,
  type IResult as IChearOldOrdersResult,
} from "./clear-old-orders";
import {
  action as total,
  type IProps as ITotalProps,
  type IResult as ITotalResult,
} from "./total";
import {
  action as quantity,
  type IProps as IQuantityProps,
  type IResult as IQuantityResult,
} from "./quantity";
import {
  action as ordersToProductsUpdate,
  type IProps as IOrdersToProductsUpdateProps,
  type IResult as IOrdersToProductsUpdateResult,
} from "./orders-to-products/update";
import {
  action as check,
  type IProps as ICheckProps,
  type IResult as ICheckResult,
} from "./check";
import {
  action as findByIdExtended,
  type IProps as IFindByIdExtendedProps,
  type IResult as IFindByIdExtendedResult,
} from "./find-by-id/extended";

export type IProps = {
  ICheckoutAttributesProps: ICheckoutAttributesProps;
  ICheckoutAttributesByCurrencyProps: ICheckoutAttributesByCurrencyProps;
  IChearOldOrdersProps: IChearOldOrdersProps;
  ITotalProps: ITotalProps;
  IQuantityProps: IQuantityProps;
  IOrdersToProductsUpdateProps: IOrdersToProductsUpdateProps;
  ICheckProps: ICheckProps;
  IFindByIdExtendedProps: IFindByIdExtendedProps;
};

export type IResult = {
  ICheckoutAttributesResult: ICheckoutAttributesResult;
  ICheckoutAttributesByCurrencyResult: ICheckoutAttributesByCurrencyResult;
  IChearOldOrdersResult: IChearOldOrdersResult;
  ITotalResult: ITotalResult;
  IQuantityResult: IQuantityResult;
  IOrdersToProductsUpdateResult: IOrdersToProductsUpdateResult;
  ICheckResult: ICheckResult;
  IFindByIdExtendedResult: IFindByIdExtendedResult;
};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary Read the checkout amount and whether the charge is one-off or recurring, including the billing interval when applicable. */
  checkoutAttributes,
  /** @summary Run the cleanup of orders that meet the application's age and status criteria. */
  clearOldOrders,
  /** @summary Calculate order totals by currency from the order lines. */
  total,
  /** @summary Read the total item quantity for the order across its product lines. */
  quantity,
  /** @summary Change an existing order line by its order-to-product link ID within the given order. */
  ordersToProductsUpdate,
  /** @summary Check payment for an order and advance its status when payment succeeds. This can change the order. */
  check,
  /** @summary Calculate checkout amount and recurrence for the order in the selected billing currency. */
  checkoutAttributesByCurrency,
  /** @summary Load the order and its related records for a detailed order view. */
  findByIdExtended,
};

import type { IModel as IEcommerceModuleOrder } from "@sps/ecommerce/models/order/sdk/model";
import type { IResult as IEcommerceModuleOrderTotalResult } from "@sps/ecommerce/models/order/sdk/server";
import type { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";
import { readOrderAggregate, type IOrderAggregateRequest } from "./utils";

export interface IProps extends IOrderAggregateRequest {}
export type IResult = {
  billingModuleCurrency: IBillingModuleCurrency;
  total: number;
  orders: (IEcommerceModuleOrder & {
    total: IEcommerceModuleOrderTotalResult["ITotalResult"];
  })[];
}[];

export function action(props: IProps): Promise<IResult> {
  return readOrderAggregate<IResult>("total", props);
}

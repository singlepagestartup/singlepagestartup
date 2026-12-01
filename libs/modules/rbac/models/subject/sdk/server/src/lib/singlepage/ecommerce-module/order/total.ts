import {
  clientHost,
  serverHost,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  UUID_VALUE_REGEX,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { IModel as IEcommerceModuleOrder } from "@sps/ecommerce/models/order/sdk/model";
import { type IResult as IEcommerceModuleOrderTotalResult } from "@sps/ecommerce/models/order/sdk/server";
import { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";

export interface IProps {
  id: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = {
  billingModuleCurrency: IBillingModuleCurrency;
  total: number;
  orders: (IEcommerceModuleOrder & {
    total: IEcommerceModuleOrderTotalResult["ITotalResult"];
  })[];
}[];

export async function action(props: IProps): Promise<IResult> {
  const { id, params, options, host = serverHost } = props;

  const apiBase = [serverHost, clientHost].find(
    (configured) => configured.replace(/\/$/, "") === host.replace(/\/$/, ""),
  );
  if (!apiBase || !UUID_VALUE_REGEX.test(id)) {
    throw new Error(
      "Validation error. Expected a configured API host and a subject UUID",
    );
  }

  const url = new URL(apiBase.replace(/\/$/, "") + route);
  url.pathname += `/${encodeURIComponent(id)}/ecommerce-module/orders/total`;
  url.search = QueryString.stringify(params);

  const headers = new Headers(
    options?.headers as ConstructorParameters<typeof Headers>[0],
  );
  headers.set("Cache-Control", "no-store");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    method: "GET",
    redirect: "error",
    cache: "no-store",
    headers,
    next: { ...options?.next, revalidate: 0 },
  };

  const res = await fetch(url.href, requestOptions);

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

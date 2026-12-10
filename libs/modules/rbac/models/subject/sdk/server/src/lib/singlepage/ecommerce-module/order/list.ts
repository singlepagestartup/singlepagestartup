import {
  serverHost,
  route,
  type ISubjectCartDetails,
  type ISubjectCustomerOrderDetails,
} from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  consistencyRequestOptions,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import {
  IModel as IEcommerceModuleOrder,
  type IPurchaseDetails,
} from "@sps/ecommerce/models/order/sdk/model";

export interface IProps {
  id: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    includePurchaseDetails?: boolean;
    includeCartDetails?: boolean;
    includeCustomerDetails?: boolean;
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = (IEcommerceModuleOrder & {
  purchaseDetails?: IPurchaseDetails;
  cartDetails?: ISubjectCartDetails;
  customerDetails?: ISubjectCustomerOrderDetails;
})[];

export async function action(props: IProps): Promise<IResult> {
  const { id, params, options, host = serverHost } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const headers = new Headers(
    options?.headers as ConstructorParameters<typeof Headers>[0],
  );
  headers.set("Cache-Control", "no-store");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "GET",
    ...options,
    cache: "no-store",
    headers,
    next: { ...options?.next, revalidate: 0 },
  };

  const url = `${host}${route}/${id}/ecommerce-module/orders?${stringifiedQuery}`;
  const res = await fetch(
    url,
    await consistencyRequestOptions(url, requestOptions),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

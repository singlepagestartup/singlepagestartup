import { serverHost, route } from "@sps/ecommerce/models/order/sdk/model";
import type { IOrderLineSelection } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import {
  NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IProps {
  id: string;
  orderToProductId: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: unknown;
  };
  options?: Partial<NextRequestOptions>;
  data: Partial<Omit<IOrderLineSelection, "id" | "orderId">>;
}

export interface IResult extends IOrderLineSelection {}

export async function action(props: IProps): Promise<IResult> {
  const {
    id,
    orderToProductId,
    params,
    data,
    options,
    host = serverHost,
  } = props;

  const formData = prepareFormDataToSend({ data });

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "PATCH",
    body: formData,
    ...options,
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/${id}/orders-to-products/${orderToProductId}?${stringifiedQuery}`,
    requestOptions,
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

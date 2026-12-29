import {
  type IModelPopulate,
  serverHost,
  route,
} from "@sps/ecommerce/models/product/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
export interface IProps {
  id: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: unknown;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = IModelPopulate;

export async function action(props: IProps): Promise<IResult> {
  const { id, params, options, host = serverHost } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "GET",
    ...options,
    cache: "no-store",
    next: { ...options?.next, revalidate: 0 },
  };

  const res = await fetch(
    `${host}${route}/${id}/populate?${stringifiedQuery}`,
    requestOptions,
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

import {
  NextRequestOptions,
  consistencyRequestOptions,
  isContentCollection,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export interface IProps {
  id: string;
  route: string;
  tag?: string;
  revalidate?: number;
  host: string;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult<T> = T | undefined;

export async function action<T>(props: IProps): Promise<IResult<T>> {
  const { id, params, route, options, host } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const noCache =
    process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ||
    isContentCollection(route);
  const headers = new Headers(options?.headers);
  if (noCache) headers.set("Cache-Control", "no-store");

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    ...(noCache ? { cache: "no-store" } : {}),
    headers,
    next: {
      tags: [[route, id].join("/")],
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/${id}?${stringifiedQuery}`,
    await consistencyRequestOptions(
      `${host}${route}/${id}?${stringifiedQuery}`,
      requestOptions,
    ),
  );

  const json = await responsePipe<{ data: IResult<T> }>({
    res,
  });

  const transformedData = transformResponseItem<IResult<T>>(json);

  return transformedData;
}

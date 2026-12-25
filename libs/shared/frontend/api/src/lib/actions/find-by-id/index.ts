import {
  NextRequestOptions,
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export type ReadRequest = (
  url: string,
  options: NextRequestOptions,
) => Promise<Response>;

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

export async function action<T>(
  props: IProps,
  read?: ReadRequest,
): Promise<IResult<T>> {
  const { id, params, route, options, host } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const headers = new Headers(options?.headers);
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD)
    headers.set("Cache-Control", "no-store");

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    ...(!read ? { cache: "no-store" as const } : {}),
    headers,
    next: {
      tags: read ? [] : [[route, id].join("/")],
      ...options?.next,
      ...(props.revalidate !== undefined
        ? { revalidate: props.revalidate }
        : {}),
    },
  };

  if (params?.deleted === "only") {
    headers.set("Cache-Control", "no-store");
    requestOptions.cache = "no-store";
  }
  const res = await (read ?? fetch)(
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

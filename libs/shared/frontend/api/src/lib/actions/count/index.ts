import {
  NextRequestOptions,
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { privateCollectionQuery } from "../find";

export interface IProps {
  route: string;
  host: string;
  catchErrors?: boolean;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = number | undefined;

export async function action(props: IProps): Promise<IResult> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const { params, route, options, host } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const noCache = productionBuild || privateCollectionQuery(props);
  const headers = new Headers(options?.headers);
  if (noCache) headers.set("Cache-Control", "no-store");

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    ...(noCache ? { cache: "no-store" } : {}),
    headers,
    next: {
      tags: [`${route}/count`],
      ...options?.next,
    },
    signal: AbortSignal.timeout(600000),
  };

  const res = await fetch(
    `${host}${route}/count?${stringifiedQuery}`,
    await consistencyRequestOptions(
      `${host}${route}/count?${stringifiedQuery}`,
      requestOptions,
    ),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
    catchErrors: props.catchErrors || productionBuild,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

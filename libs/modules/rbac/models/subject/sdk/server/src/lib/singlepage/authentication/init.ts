import {
  sessionRequest,
  sessionResult,
  type IBrowserSession,
  type IBrowserResult,
} from "./session";
import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IProps {
  host?: string;
  catchErrors?: boolean;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = {
  jwt: string;
  refresh: string;
};

export function action(
  props: IProps & IBrowserSession,
): Promise<IBrowserResult>;
export function action(props: IProps): Promise<IResult>;
export async function action(
  props: IProps & Partial<IBrowserSession>,
): Promise<IBrowserResult> {
  const { params, options, host = serverHost } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const headers = new Headers(options?.headers);
  headers.set("Cache-Control", "no-store");

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "GET",
    ...options,
    next: {
      ...options?.next,
    },
    headers,
  };

  const res = await fetch(
    `${host}${route}/authentication/init?${stringifiedQuery}`,
    sessionRequest(props, requestOptions),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
    onUnauthorized: props.browserSession ? () => undefined : undefined,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return sessionResult(props, transformedData);
}

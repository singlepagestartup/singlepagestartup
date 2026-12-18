import {
  sessionRequest,
  sessionResult,
  type IBrowserSession,
  type IBrowserResult,
} from "./session";
import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

interface ITransportProps {
  host?: string;
  onUnauthorized?: () => void;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export interface IProps extends ITransportProps {
  data: {
    refresh: string;
  };
}

export type IResult = {
  jwt: string;
  refresh: string;
};

export function action(
  props: ITransportProps & IBrowserSession,
): Promise<IBrowserResult>;
export function action(props: IProps): Promise<IResult>;
export async function action(
  props: (IProps | ITransportProps) & Partial<IBrowserSession>,
): Promise<IBrowserResult> {
  const { params, options, host = serverHost } = props;

  const formData =
    "data" in props && !props.browserSession
      ? prepareFormDataToSend({ data: props.data })
      : undefined;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "POST",
    body: formData,
    ...options,
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/authentication/refresh?${stringifiedQuery}`,
    sessionRequest(props, requestOptions),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
    onUnauthorized: props.onUnauthorized,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return sessionResult(props, transformedData);
}

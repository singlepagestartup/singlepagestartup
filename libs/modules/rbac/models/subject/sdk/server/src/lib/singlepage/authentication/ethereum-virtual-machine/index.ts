import {
  sessionRequest,
  sessionResult,
  type IBrowserSession,
  type IBrowserResult,
} from "../session";
import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import type { Address, Hex } from "viem";

export interface IProps {
  host?: string;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
  data: {
    address: Address;
    message: string;
    signature: Hex;
  };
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
  const { params, data, options, host = serverHost } = props;

  const formData = prepareFormDataToSend({ data });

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
    `${host}${route}/authentication/ethereum-virtual-machine?${stringifiedQuery}`,
    sessionRequest(props, requestOptions),
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
    onUnauthorized: props.browserSession ? () => undefined : undefined,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return sessionResult(props, transformedData);
}

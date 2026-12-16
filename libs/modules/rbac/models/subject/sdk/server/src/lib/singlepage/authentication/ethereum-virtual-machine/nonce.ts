import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import type { Address } from "viem";

export interface IProps {
  host?: string;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
  data: {
    address: Address;
    purpose?: "authentication" | "link";
    chainId?: number;
  };
}

export type IResult = {
  nonce: string;
  /** The exact text to sign. The client must not rebuild or edit it. */
  message: string;
  issuedAt: string;
  expiresAt: string;
};

export async function action(props: IProps): Promise<IResult> {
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
    cache: "no-store",
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/authentication/ethereum-virtual-machine/nonce?${stringifiedQuery}`,
    requestOptions,
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

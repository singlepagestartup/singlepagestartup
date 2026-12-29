import {
  clientHost,
  route,
  type IMessageDeleteResult,
} from "@sps/broadcast/models/channel/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IProps {
  id: string;
  messageId: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = IMessageDeleteResult;

export async function action(props: IProps): Promise<IResult | undefined> {
  const { id, messageId, params, options, host = clientHost } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    method: "DELETE",
    ...options,
    headers: saturateHeaders(options?.headers),
    next: {
      ...options?.next,
    },
  };

  const res = await fetch(
    `${host}${route}/${id}/messages/${messageId}?${stringifiedQuery}`,
    requestOptions,
  );

  const json = await responsePipe<{ data: IResult }>({
    res,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

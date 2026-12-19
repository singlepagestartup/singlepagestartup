import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";
import {
  route,
  serverHost,
  type IOfferQuoteInput,
  type IOfferQuote,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";

export interface IProps {
  data: Omit<IOfferQuoteInput, "lineId" | "services"> & {
    services?: Omit<
      NonNullable<IOfferQuoteInput["services"]>[number],
      "lineId"
    >[];
  };
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export async function action(props: IProps): Promise<IOfferQuote> {
  const { offerId, ...selection } = props.data;
  const headers = new Headers(props.options?.headers);
  headers.set("Content-Type", "application/json");
  const response = await fetch(
    (props.host ?? serverHost) +
      route +
      "/" +
      encodeURIComponent(offerId) +
      "/quote",
    {
      ...props.options,
      method: "POST",
      headers,
      credentials: props.options?.credentials ?? "include",
      cache: "no-store",
      body: JSON.stringify(selection),
    },
  );
  const json = await responsePipe<{ data: IOfferQuote }>({ res: response });
  if (!json?.data) {
    throw new Error("No quote returned for this offer");
  }
  return json.data;
}

import { factory } from "@sps/shared-frontend-server-api";
import {
  route,
  IModel,
  serverHost,
  options,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";

import { action as quote, type IProps as IQuoteProps } from "./quote";
import {
  action as addressSuggestions,
  type IProps as IAddressSuggestionsProps,
} from "./address-suggestions";
export type IProps = {
  IQuoteProps: IQuoteProps;
  IAddressSuggestionsProps: IAddressSuggestionsProps;
};

export type IResult = {};

export const api = {
  /** @summary Calculate a quote for a store offer using quantity, currency and optional destination. This does not place an order. */
  quote,
  /** @summary Suggest delivery addresses for a search string in the requested language for a particular offer. */
  addressSuggestions,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
  }),
};

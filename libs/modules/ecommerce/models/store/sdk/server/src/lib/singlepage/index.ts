import { responsePipe } from "@sps/shared-utils";
import { factory } from "@sps/shared-frontend-server-api";
import {
  storeProductsPath,
  type IStoreProductsRequest,
  type IStoreProducts,
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/ecommerce/models/store/sdk/model";

export type IProps = {};

export type IResult = {};

async function products({
  storeId,
  host = serverHost,
  options,
}: IStoreProductsRequest) {
  const res = await fetch(host + storeProductsPath(storeId), {
    ...options,
    cache: "no-store",
  });
  const json = await responsePipe<{ data: IStoreProducts }>({ res });
  if (!json?.data) throw new Error("The storefront returned no catalog");
  return json.data;
}
export const api = {
  /** @summary List products offered by the specified store. */
  products,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
};

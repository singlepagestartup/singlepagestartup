import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/ecommerce/models/product/sdk/model";
import {
  action as findByIdPopulate,
  type IProps as IFindByIdPopulateProps,
  type IResult as IFindByIdPopulateResult,
} from "./find-by-id/populate";

export type IProps = {
  IFindByIdPopulateProps: IFindByIdPopulateProps;
};

export type IResult = {
  IFindByIdPopulateResult: IFindByIdPopulateResult;
};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary Read one product and its related catalogue data in the same response. */
  findByIdPopulate,
};

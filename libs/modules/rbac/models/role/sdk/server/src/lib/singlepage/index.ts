import {
  action as publicResourceIds,
  type IProps as IPublicResourceIdsProps,
  type IResult as IPublicResourceIdsResult,
} from "./public-resource-ids";
import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/rbac/models/role/sdk/model";

export type IProps = { IPublicResourceIdsProps: IPublicResourceIdsProps };

export type IResult = { IPublicResourceIdsResult: IPublicResourceIdsResult };

export const api = {
  /** @summary List IDs of the selected resource that are readable by the public audience. */
  publicResourceIds,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
};

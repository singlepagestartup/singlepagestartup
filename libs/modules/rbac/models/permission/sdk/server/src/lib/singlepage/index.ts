import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/rbac/models/permission/sdk/model";
import {
  action as findByRoute,
  type IProps as IFoundByRouteProps,
  type IResult as IFoundByRouteResult,
} from "./find-by-route";
import {
  action as resolveByRoute,
  type IProps as IResolveByRouteProps,
  type IResult as IResolveByRouteResult,
} from "./resolve-by-route";

export type IProps = {
  IFoundByRouteProps: IFoundByRouteProps;
  IResolveByRouteProps: IResolveByRouteProps;
};

export type IResult = {
  IFoundByRouteResult: IFoundByRouteResult;
  IResolveByRouteResult: IResolveByRouteResult;
};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary Find the HTTP Permission matching a route and method. This lookup alone does not establish a user's access. */
  findByRoute,
  /** @summary Resolve the matching and root Permissions for an HTTP request, optionally including billing requirements. */
  resolveByRoute,
};

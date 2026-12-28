"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeAddOfferPath, route } from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../../../utils";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdCartAddResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
    storeAddOfferPath,
    (_result, { id }) =>
      Promise.all([
        invalidateRouteQueries(
          queryClient,
          `${route}/${id}/social-module/profiles`,
        ),
        invalidateRouteQueries(
          queryClient,
          `${route}/${id}/ecommerce-module/orders`,
        ),
      ]),
  );
}

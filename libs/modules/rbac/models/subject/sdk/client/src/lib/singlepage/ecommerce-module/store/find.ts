"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  ecommerceModuleStoreListPath,
  type IStoreQuery,
  type IStoreMembership,
  type IStoreListItem,
} from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "./utils";

export type IProps<P extends IStoreQuery | undefined = undefined> = Omit<
  IServerProps["IEcommerceModuleStoreFindProps"],
  "params"
> & {
  params?: P;
} & IQueryOptions;

export type IResult<P extends IStoreQuery | undefined = undefined> =
  P extends undefined ? IStoreListItem[] : IStoreMembership[];

export function action<P extends IStoreQuery | undefined = undefined>(
  props: IProps<P>,
) {
  return useStoreQuery<IProps<P>, IResult<P>>(
    ecommerceModuleStoreListPath(props),
    props,
    api.ecommerceModuleStoreFind<P>,
    Boolean(props.params?.storeSlug !== ""),
    ["rbac.roles", "rbac.subjects-to-roles"],
  );
}

"use client";

import { useMutation } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  storeDirectoryRecordPath,
  type IStoreCatalogDirectoryUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  queryClient,
  patchInListQueries,
  consistencyQueryKey,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import { reconcileDirectories, directoryRoutes } from "../../product/cache";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateProps"];
export type IProps = Omit<IVariables, "data">;
export function action(props: IProps) {
  const path = storeDirectoryRecordPath(props);
  const host = props.host ?? clientHost;
  return useMutation({
    mutationKey: [path],
    mutationFn: (data: IStoreCatalogDirectoryUpdate) =>
      api.ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate({
        ...props,
        data,
        host,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    onError: () => invalidateRouteQueries(queryClient, path),
    async onSuccess(result, input) {
      const rawRoute = directoryRoutes[input.kind];
      const patch =
        input.kind === "attributes"
          ? {
              slug: result.slug,
              adminTitle: result.adminTitle,
              [result.field === "number" ? "number" : "string"]: result.value,
            }
          : {
              slug: result.slug,
              adminTitle: result.adminTitle,
              title: result.title,
              ...(result.field && { field: result.field }),
            };
      patchInListQueries(queryClient, rawRoute, result.id, {
        id: result.id,
        ...patch,
        updatedAt: result.updatedAt,
      });
      queryClient.setQueryData(
        consistencyQueryKey(path, undefined, host),
        result,
      );
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: path,
        props: { id: props.id, storeId: props.ecommerceModuleStoreId },
        result: { id: result.id },
        timestamp: Date.now(),
        requestId: createId(),
      });
      await reconcileDirectories(input);
    },
  });
}

"use client";

import { useMutation } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  clientHost,
  storeDirectoryPath,
  type IStoreCatalogDirectoryCreate,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import { reconcileDirectories } from "../product/cache";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdDirectoryCreateResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdDirectoryCreateProps"];
export type IProps = Omit<IVariables, "data">;
export function action(props: IProps) {
  const path = storeDirectoryPath(props);
  return useMutation({
    mutationKey: [path],
    mutationFn: (data: IStoreCatalogDirectoryCreate) =>
      api.ecommerceModuleStoreFindByIdDirectoryCreate({
        ...props,
        data,
        host: props.host ?? clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    async onSuccess(result, input) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: path,
        props: {
          id: props.id,
          storeId: props.ecommerceModuleStoreId,
          kind: props.kind,
        },
        result: { id: result.id },
        timestamp: Date.now(),
        requestId: createId(),
      });
      await reconcileDirectories(input);
    },
  });
}

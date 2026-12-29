"use client";
import "client-only";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IComponentProps } from "./interface";

export function Component({
  data,
  ecommerceModuleStoreId,
  children,
}: IComponentProps) {
  const options = api.ecommerceModuleStoreFindByIdCurrencyFind({
    id: data.id,
    ecommerceModuleStoreId,
  });
  const create = api.ecommerceModuleStoreFindByIdProductCreate();
  return (
    <>
      {children({
        currencies: options.isError ? [] : (options.data ?? []),
        failed: options.isError,
        pending: options.isPending,
        retry: () => void options.refetch(),
        saving: create.isPending,
        create: ({ data: product, images }) =>
          create.mutateAsync({
            id: data.id,
            ecommerceModuleStoreId,
            data: product,
            images,
          }),
      })}
    </>
  );
}

"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";

export function useWorkspaceStore(subjectId: string, storeSlug: string) {
  const stores = subjectApi.ecommerceModuleStoreFind({
    id: subjectId,
    params: { storeSlug },
  });
  const selectedStore = stores.data?.find((store) => store.slug === storeSlug);
  const storeId = selectedStore?.id ?? "";
  const options = subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskOptions({
    id: subjectId,
    ecommerceModuleStoreId: storeId,
  });
  const funnels = subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFind({
    id: subjectId,
    ecommerceModuleStoreId: storeId,
    params: { limit: 100 },
  });
  return { stores, selectedStore, storeId, options, funnels };
}

"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";

export function useWorkspaceStore(subjectId: string, storeSlug: string) {
  const stores = subjectApi.crmWorkspace.useStores(subjectId, storeSlug);
  const selectedStore = stores.data?.find((store) => store.slug === storeSlug);
  const storeId = selectedStore?.id ?? "";
  const options = subjectApi.crmWorkspace.useOptions(subjectId, storeId);
  const funnels = subjectApi.crmWorkspace.useFunnels({
    id: subjectId,
    params: { storeId, limit: 100 },
  });
  return { stores, selectedStore, storeId, options, funnels };
}

"use client";
import {
  clientHost,
  storeFunnelPath,
  type ICrmWorkspaceFunnel,
} from "@sps/rbac/models/subject/sdk/model";
import {
  queryClient,
  consistencyQueryKey,
} from "@sps/shared-frontend-client-api";
export function saveFunnel(
  result: { data: ICrmWorkspaceFunnel },
  { id }: { id: string },
) {
  const saved = result.data;
  queryClient.setQueryData<ICrmWorkspaceFunnel>(
    consistencyQueryKey(
      storeFunnelPath({ id, ecommerceModuleStoreId: saved.storeId }),
      { funnelSlug: saved.slug },
      clientHost,
    ),
    (current) =>
      current && current.revision > saved.revision ? current : saved,
  );
}

"use client";

import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/client";
import { route as rbacModuleSubjectRoute } from "@sps/rbac/models/subject/sdk/model";
import type { IAdminPermissionProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table-controller/Access";

export function RecordPermission({
  subjectId,
  method,
  route,
  children,
}: IAdminPermissionProps) {
  const permission = { type: "HTTP" as const, method, route };
  const query = rbacModuleSubjectApi.authenticationIsAuthorized({
    params: { permission },
    options: { cache: "no-store" },
    reactQueryOptions: {
      queryKey: [
        rbacModuleSubjectRoute + "/authentication/is-authorized",
        subjectId,
        method,
        route,
      ],
      retry: false,
      gcTime: 0,
      staleTime: 0,
      refetchOnWindowFocus: true,
    },
  });
  return children(
    query.isPending
      ? undefined
      : !query.isError &&
          query.data?.ok === true &&
          query.data.public === false,
  );
}

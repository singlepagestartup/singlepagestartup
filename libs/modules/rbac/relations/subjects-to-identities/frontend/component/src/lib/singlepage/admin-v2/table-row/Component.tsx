"use client";

import { useCallback } from "react";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import {
  api,
  queryClient,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { adminRecordsRoute } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { SubjectsToIdentitiesRow } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const { mutate } = api.delete({
    reactQueryOptions: {
      onSuccess: () => invalidateRouteQueries(queryClient, adminRecordsRoute),
    },
  });
  const deleteRow = useCallback((id: string) => mutate({ id }), [mutate]);

  return (
    <SubjectsToIdentitiesRow
      language={props.language}
      isServer={false}
      variant={props.variant}
      className={props.className}
      data={props.data}
      readOnly={props.readOnly}
      onDelete={deleteRow}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
    />
  );
}

"use client";

import { useCallback, useMemo } from "react";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import {
  api,
  queryClient,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import {
  adminRecordsRoute,
  providerIdentityRelationVariants,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { TableRowSelection } from "@sps/shared-frontend-components/singlepage/admin-v2/table/TableRowSelection";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table/Component";
import { SubjectsToIdentitiesRow } from "../table-row/ClientComponent";
import type { IComponentPropsExtended } from "./interface";

const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

export function Component(props: IComponentPropsExtended) {
  const { mutate, mutateAsync } = api.delete({
    reactQueryOptions: {
      onSuccess: () => invalidateRouteQueries(queryClient, adminRecordsRoute),
    },
  });
  const deleteRow = useCallback((id: string) => mutate({ id }), [mutate]);
  const deleteSelectedRow = useCallback(
    (id: string) => mutateAsync({ id }),
    [mutateAsync],
  );
  const selectableRowIds = useMemo(
    () =>
      props.data.flatMap((row) =>
        providerVariants.has(row.variant) ? [] : [row.id],
      ),
    [props.data],
  );

  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
    >
      <TableRowSelection
        rowIds={selectableRowIds}
        onDelete={deleteSelectedRow}
      />
      {props.data.map((row) => (
        <SubjectsToIdentitiesRow
          key={row.id}
          language={props.language}
          isServer={false}
          variant="admin-v2-table-row"
          data={row}
          readOnly={providerVariants.has(row.variant)}
          onDelete={deleteRow}
          leftModelAdminForm={props.leftModelAdminForm}
          rightModelAdminForm={props.rightModelAdminForm}
          leftModelAdminFormLabel={props.leftModelAdminFormLabel}
          rightModelAdminFormLabel={props.rightModelAdminFormLabel}
        />
      ))}
      {props.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No identity associations
        </p>
      )}
    </ParentComponent>
  );
}

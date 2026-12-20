"use client";

import { useCallback, useMemo } from "react";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import {
  api,
  queryClient,
  useDeleteAdminRecord,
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

function getDeleteErrorMessage(error: unknown): string | undefined {
  if (
    !(error instanceof Error) ||
    !("status" in error) ||
    error.status !== 409
  ) {
    return undefined;
  }
  switch (error.message) {
    case "Conflict error. The provider connection is retained for its history":
      return "This connection is part of the execution or transaction history.";
    default:
      return undefined;
  }
}

export function Component({
  showSelection = true,
  ...props
}: IComponentPropsExtended & { showSelection?: boolean }) {
  const { mutateAsync } = api.delete({
    reactQueryOptions: {
      onSuccess: () => invalidateRouteQueries(queryClient, adminRecordsRoute),
    },
  });
  const { mutateAsync: deleteAdminRecord } = useDeleteAdminRecord();
  const variantsById = useMemo(
    () => new Map(props.data.map(({ id, variant }) => [id, variant])),
    [props.data],
  );
  const selectableRowIds = useMemo(
    () =>
      props.readOnly
        ? []
        : props.data
            .filter((row) => row.variant !== "provider-connection-history")
            .map((row) => row.id),
    [props.readOnly, props.data],
  );

  const deleteRow = useCallback(
    async (id: string) => {
      const variant = variantsById.get(id);
      if (
        props.readOnly ||
        variant === undefined ||
        variant === "provider-connection-history"
      ) {
        return;
      }
      return providerVariants.has(variant)
        ? deleteAdminRecord({ id })
        : mutateAsync({ id });
    },
    [props.readOnly, variantsById, deleteAdminRecord, mutateAsync],
  );
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
    >
      {showSelection && (
        <TableRowSelection
          rowIds={selectableRowIds}
          onDelete={deleteRow}
          getDeleteErrorMessage={getDeleteErrorMessage}
        />
      )}
      {props.data.map((row) => (
        <SubjectsToIdentitiesRow
          key={row.id}
          language={props.language}
          isServer={false}
          variant="admin-v2-table-row"
          data={row}
          readOnly={
            props.readOnly || row.variant === "provider-connection-history"
          }
          selectionDisabled={!showSelection}
          className={props.className}
          onDelete={deleteRow}
          getDeleteErrorMessage={getDeleteErrorMessage}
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

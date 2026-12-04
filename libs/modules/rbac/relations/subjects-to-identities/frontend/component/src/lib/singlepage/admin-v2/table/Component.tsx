"use client";

import { useCallback, useMemo } from "react";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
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
import type { IProviderAssociation } from "../form/interface";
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
    case "Conflict error. Delete this connection's provider assignments and defaults first":
      return "Delete this connection’s provider assignments and defaults first.";
    case "Conflict error. Resolve this connection's pending funded executions first":
      return "Resolve this connection’s pending funded executions first.";
    default:
      return undefined;
  }
}

interface IRowsProps extends IComponentPropsExtended {
  storeIds: readonly string[];
  actorSubjectId?: string;
  showSelection: boolean;
}

function Rows({
  storeIds,
  actorSubjectId = "",
  showSelection,
  ...props
}: IRowsProps) {
  const settings = subjectApi.useProviderAssociationSettings(
    actorSubjectId,
    storeIds,
  );
  const providerRows = useMemo(() => {
    const stores = new Map(storeIds.map((id, index) => [id, settings[index]]));
    const providers = new Map<string, IProviderAssociation>();

    for (const row of props.data) {
      if (!row.storeId || !providerVariants.has(row.variant)) {
        continue;
      }
      const store = stores.get(row.storeId);
      if (!store) {
        continue;
      }
      const assignment = store.assignments.find(({ id }) => id === row.id);
      const connection = store.connections.find(({ id, identityId }) =>
        assignment
          ? identityId === assignment.identityId
          : row.variant === "provider-owner"
            ? identityId === row.identityId
            : id === row.id,
      );
      if (connection) {
        providers.set(row.id, {
          actorSubjectId,
          storeId: row.storeId,
          connection,
          assignment,
        });
      }
    }
    return providers;
  }, [storeIds, settings, actorSubjectId, props.data]);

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
    () => (props.readOnly ? [] : Array.from(variantsById.keys())),
    [props.readOnly, variantsById],
  );

  const deleteRow = useCallback(
    async (id: string) => {
      const variant = variantsById.get(id);
      if (props.readOnly || variant === undefined) {
        return;
      }
      return providerVariants.has(variant)
        ? deleteAdminRecord({ id })
        : mutateAsync({ id });
    },
    [props.readOnly, variantsById, deleteAdminRecord, mutateAsync],
  );
  const getDeleteBatches = useCallback(
    (ids: readonly string[]) => {
      // Remove selected assignments and defaults before their connections.
      const connections: string[] = [];
      const otherRelations: string[] = [];
      for (const id of ids) {
        if (variantsById.get(id) === "provider-connection") {
          connections.push(id);
        } else {
          otherRelations.push(id);
        }
      }
      return [otherRelations, connections];
    },
    [variantsById],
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
          getDeleteBatches={getDeleteBatches}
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
          provider={providerRows.get(row.id)}
          readOnly={props.readOnly}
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

export function Component({
  showSelection = true,
  ...props
}: IComponentPropsExtended & { showSelection?: boolean }) {
  const storeIds = useMemo(
    () => [
      ...new Set(
        props.data.flatMap((row) =>
          row.storeId && providerVariants.has(row.variant) ? [row.storeId] : [],
        ),
      ),
    ],
    [props.data],
  );

  const rows = (
    <Rows {...props} storeIds={storeIds} showSelection={showSelection} />
  );
  if (storeIds.length === 0) {
    return rows;
  }

  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
      fallback={rows}
      skeleton={rows}
    >
      {({ data, authenticated }) => (
        <Rows
          {...props}
          storeIds={storeIds}
          showSelection={showSelection}
          actorSubjectId={authenticated ? data?.id : undefined}
        />
      )}
    </Subject>
  );
}

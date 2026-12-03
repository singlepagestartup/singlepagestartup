"use client";

import { useCallback, useMemo } from "react";
import { invalidateRouteQueries } from "@sps/shared-frontend-client-api";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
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
import type { IProviderAssociation } from "../form/interface";
import type { IComponentPropsExtended } from "./interface";

const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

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
        assignment ? identityId === assignment.identityId : id === row.id,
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
  const selectableRowIds = useMemo(
    () =>
      props.data
        .filter((row) => {
          if (props.readOnly) return false;
          const provider = providerRows.get(row.id);
          return (
            !providerVariants.has(row.variant) ||
            provider?.assignment ||
            provider?.connection.active
          );
        })
        .map(({ id }) => id),
    [props.data, props.readOnly, providerRows],
  );

  const deleteRow = useCallback(
    async (id: string) => {
      const row = props.data.find((item) => item.id === id);
      if (!row) {
        return;
      }
      if (!providerVariants.has(row.variant)) {
        return mutateAsync({ id });
      }
      const provider = providerRows.get(id);
      if (!provider) {
        throw new Error(
          "Permission error. Provider association access is required",
        );
      }
      const { actorSubjectId, storeId, connection, assignment } = provider;
      return subjectApi.changeProviderConnection({
        id: actorSubjectId,
        storeId,
        data: assignment
          ? {
              operation: "remove-assignment",
              storeId,
              connectionId: connection.id,
              assignmentId: assignment.id,
            }
          : {
              operation: "revoke",
              storeId,
              connectionId: connection.id,
              expectedVersion: connection.version,
            },
      });
    },
    [props.data, providerRows, mutateAsync],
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
          confirmationDescription={
            providerRows.size
              ? "Sign-in associations and grants will be removed. Provider connections will be revoked and their history will stay available."
              : undefined
          }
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
          className={props.className}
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

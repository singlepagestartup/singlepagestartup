"use client";

import { memo, useCallback } from "react";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";
import { RowFields } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Fields";
import { Component as AdminForm } from "../form";
import type { ISubjectsToIdentitiesRowProps } from "./interface";
import {
  type IAdminRecord,
  providerIdentityRelationVariants,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import { ProviderDetails } from "@sps/rbac/models/identity/frontend/component/src/lib/singlepage/admin-v2/form/ProviderDetails";
import { ProviderAssociationForm } from "../form/ProviderAssociationForm";

const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

function Row<M extends IAdminRecord>(props: ISubjectsToIdentitiesRowProps<M>) {
  const { data, onDelete, provider } = props;
  const isProvider = providerVariants.has(data.variant);
  const readOnly = props.readOnly || (isProvider && !provider);
  const canEdit =
    !readOnly && (!provider?.assignment || provider.connection.active);
  const canDelete =
    !readOnly &&
    (!isProvider ||
      Boolean(provider?.assignment || provider?.connection.active));
  const renderEditForm = useCallback(
    () =>
      provider ? (
        <ProviderAssociationForm
          key={provider.assignment?.id ?? provider.connection.version}
          language={props.language}
          id={data.id}
          provider={provider}
        />
      ) : (
        <AdminForm
          language={props.language}
          isServer={false}
          variant="admin-v2-form"
          data={{ id: data.id }}
        />
      ),
    [props.language, data.id, provider],
  );
  const renderSubject = useCallback(
    () => (
      <Subject
        language={props.language}
        isServer={false}
        variant="admin-v2-form"
        data={{ id: data.subjectId }}
      />
    ),
    [props.language, data.subjectId],
  );
  const renderIdentity = useCallback(
    () =>
      isProvider ? (
        <ProviderDetails language={props.language} id={data.identityId} />
      ) : (
        <Identity
          language={props.language}
          isServer={false}
          variant="admin-v2-form"
          data={{ id: data.identityId }}
        />
      ),
    [isProvider, props.language, data.identityId],
  );
  const deleteRow = useCallback(() => onDelete?.(data.id), [onDelete, data.id]);

  return (
    <ParentComponent
      module="rbac"
      name="subjects-to-identities"
      type="relation"
      language={props.language}
      isServer={false}
      variant={props.variant}
      className={props.className}
      data={data}
      readOnly={readOnly}
      selectionDisabled={!canDelete}
      adminForm={canEdit ? renderEditForm : undefined}
      leftModelAdminForm={props.leftModelAdminForm ?? renderSubject}
      rightModelAdminForm={props.rightModelAdminForm ?? renderIdentity}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel ?? "Subject"}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel ?? "Identity"}
      deleteLabel={isProvider && !provider?.assignment ? "Revoke" : "Delete"}
      onDelete={canDelete && onDelete ? deleteRow : undefined}
    >
      <RowFields
        fields={[
          { label: "ID", value: data.id },
          { label: "Variant", value: data.variant },
          { label: "Subject ID", value: data.subjectId },
          { label: "Identity ID", value: data.identityId },
          ...(data.ownerId ? [{ label: "Owner ID", value: data.ownerId }] : []),
          ...(data.storeId ? [{ label: "Store ID", value: data.storeId }] : []),
          ...(provider && !provider.assignment
            ? [
                {
                  label: "Status",
                  value: provider.connection.active ? "Active" : "Revoked",
                },
              ]
            : []),
        ]}
      />
    </ParentComponent>
  );
}

export const SubjectsToIdentitiesRow = memo(Row) as typeof Row;

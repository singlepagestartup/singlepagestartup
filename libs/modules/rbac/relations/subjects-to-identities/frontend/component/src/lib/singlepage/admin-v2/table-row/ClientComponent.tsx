"use client";

import { memo, useCallback } from "react";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";
import { RowFields } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Fields";
import { Component as AdminForm } from "../form";
import type { ISubjectsToIdentitiesRowProps } from "./interface";
import type { IAdminRecord } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

function Row<M extends IAdminRecord>(props: ISubjectsToIdentitiesRowProps<M>) {
  const { data, onDelete, readOnly } = props;
  const renderEditForm = useCallback(
    () => (
      <AdminForm
        language={props.language}
        isServer={false}
        variant="admin-v2-form"
        data={{ id: data.id }}
      />
    ),
    [props.language, data.id],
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
      adminForm={readOnly ? undefined : renderEditForm}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
      onDelete={readOnly ? undefined : deleteRow}
    >
      <RowFields
        fields={[
          { label: "ID", value: data.id },
          { label: "Variant", value: data.variant },
          { label: "Subject ID", value: data.subjectId },
          { label: "Identity ID", value: data.identityId },
          ...(data.ownerId ? [{ label: "Owner ID", value: data.ownerId }] : []),
          ...(data.storeId ? [{ label: "Store ID", value: data.storeId }] : []),
        ]}
      />
    </ParentComponent>
  );
}

export const SubjectsToIdentitiesRow = memo(Row) as typeof Row;

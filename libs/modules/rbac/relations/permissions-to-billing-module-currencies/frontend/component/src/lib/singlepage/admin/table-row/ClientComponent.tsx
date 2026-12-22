"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/rbac/relations/permissions-to-billing-module-currencies/sdk/client";
import { Component as AdminForm } from "../form";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table-row/Component";

export const Component = memo(function Component(
  props: IComponentPropsExtended,
) {
  const { mutate: deleteRecord } = api.delete();
  const onDelete = useCallback(() => {
    if (props.data?.id) {
      deleteRecord({ id: props.data.id });
    }
  }, [deleteRecord, props.data?.id]);
  const renderAdminForm = useCallback(() => {
    return (
      <AdminForm
        language={props.language}
        isServer={false}
        variant="admin-form"
        data={props.data}
      />
    );
  }, [props.data, props.language]);

  return (
    <ParentComponent
      {...props}
      module="rbac"
      name="permissions-to-billing-module-currencies"
      type="relation"
      adminForm={renderAdminForm}
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-4 pt-6">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Variant</p>
          <p className="truncate">{props.data.variant}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Amount</p>
          <p className="truncate">{props.data.amount}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

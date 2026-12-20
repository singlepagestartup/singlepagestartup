"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/rbac/models/permission/sdk/client";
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

  return (
    <ParentComponent
      {...props}
      module="rbac"
      name="permission"
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-4 pt-6">
        <div className="flex flex-col col-span-3 gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Path</p>
          <p className="truncate">{props.data.path}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Method</p>
          <p className="truncate">{props.data.method.toUpperCase()}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Type</p>
          <p className="truncate">{props.data.type.toUpperCase()}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/knowledge/relations/sources-to-file-storage-module-files/sdk/client";
import { Component as AdminForm } from "../form";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";

export const Component = memo(function Component(
  props: IComponentPropsExtended,
) {
  const { mutateAsync: deleteRecord } = api.delete();
  const onDelete = useCallback(() => {
    if (!props.data?.id) return undefined;
    return deleteRecord({ id: props.data.id });
  }, [deleteRecord, props.data?.id]);
  const renderAdminForm = useCallback(() => {
    return (
      <AdminForm
        language={props.language}
        isServer={false}
        variant="admin-v2-form"
        data={props.data}
      />
    );
  }, [props.data, props.language]);

  return (
    <ParentComponent
      {...props}
      isServer={false}
      module="knowledge"
      name="sources-to-file-storage-module-files"
      type="relation"
      adminForm={renderAdminForm}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Source ID</p>
          <p className="truncate font-mono text-xs">{props.data.sourceId}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">File ID</p>
          <p className="truncate font-mono text-xs">
            {props.data.fileStorageModuleFileId}
          </p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">ID</p>
          <p className="truncate font-mono text-xs">{props.data.id}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

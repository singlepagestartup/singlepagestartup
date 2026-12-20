"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/file-storage/models/file/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";
import { Component as Default } from "../../default";
import { internationalization } from "@sps/shared-configuration";

export const Component = memo(function Component(
  props: IComponentPropsExtended,
) {
  const { mutateAsync: deleteRecord } = api.delete();
  const onDelete = useCallback(() => {
    if (!props.data?.id) return undefined;
    return deleteRecord({ id: props.data.id });
  }, [deleteRecord, props.data?.id]);

  return (
    <ParentComponent
      {...props}
      module="file-storage"
      name="file"
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">ID</p>
          <p className="truncate font-mono text-xs">{props.data.id}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Admin title</p>
          <p className="truncate">{props.data.adminTitle}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Variant</p>
          <p className="truncate">{props.data.variant}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">File</p>
          <p className="truncate">{props.data.file}</p>
          {props.data.file ? (
            <Default
              isServer={false}
              data={props.data}
              variant="default"
              language={internationalization.defaultLanguage.code}
            />
          ) : null}
        </div>
      </div>
    </ParentComponent>
  );
});

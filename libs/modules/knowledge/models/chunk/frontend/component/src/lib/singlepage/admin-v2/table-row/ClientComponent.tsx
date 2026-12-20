"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api, Provider } from "@sps/knowledge/models/chunk/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";

export const Component = memo(function Component(
  props: IComponentPropsExtended,
) {
  const { mutateAsync: deleteRecord } = api.delete();
  const onDelete = useCallback(() => {
    if (!props.data?.id) return undefined;
    return deleteRecord({ id: props.data.id });
  }, [deleteRecord, props.data?.id]);

  return (
    <Provider>
      <ParentComponent
        {...props}
        module="knowledge"
        name="chunk"
        onDelete={onDelete}
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">Text</p>
            <p className="truncate">{props.data.text}</p>
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">Chunk Index</p>
            <p className="truncate">{props.data.chunkIndex}</p>
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">Tokens</p>
            <p className="truncate">{props.data.tokenEstimate}</p>
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">Content Hash</p>
            <p className="truncate font-mono text-xs">
              {props.data.contentHash}
            </p>
          </div>
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">ID</p>
            <p className="truncate font-mono text-xs">{props.data.id}</p>
          </div>
        </div>
      </ParentComponent>
    </Provider>
  );
});

"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/billing/models/currency/sdk/client";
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
    <ParentComponent {...props} onDelete={onDelete}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-4 pt-6">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Title</p>
          <p className="truncate">{props.data.title}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Symbol</p>
          <p className="truncate">{props.data.symbol}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Slug</p>
          <p className="truncate">{props.data.slug}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Variant</p>
          <p className="truncate">{props.data.variant}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

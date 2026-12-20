"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/ecommerce/models/attribute/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table-row/Component";
import { internationalization } from "@sps/shared-configuration";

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
      module="ecommerce"
      name="attribute"
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-4 pt-6">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Admin title</p>
          <p className="truncate">{props.data.adminTitle}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">String</p>
          <p className="truncate">
            {props.data.string?.[internationalization.defaultLanguage.code]}
          </p>
        </div>
        {props.data.formula && (
          <div className="flex flex-col gap-0.5 overflow-hidden">
            <p className="text-xs text-muted-foreground">Formula</p>
            <p className="truncate font-mono" title={props.data.formula}>
              {props.data.formula}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Number</p>
          <p className="truncate">{props.data.number}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Boolean</p>
          <p className="truncate">{props.data.boolean}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Datetime</p>
          <p className="truncate">{props.data.datetime?.toLocaleString()}</p>
        </div>
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Variant</p>
          <p className="truncate">{props.data.variant}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

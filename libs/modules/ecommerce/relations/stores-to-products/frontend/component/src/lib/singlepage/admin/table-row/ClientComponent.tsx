"use client";

import { memo, useCallback } from "react";

import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/ecommerce/relations/stores-to-products/sdk/client";
import { Component as AdminForm } from "../form";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table-row/Component";
import { Component as StoresToProductsToAttributes } from "@sps/ecommerce/relations/stores-to-products-to-attributes/frontend/component";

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
        storesToProductsToAttributes={({ data }) => {
          if (!data) {
            return;
          }

          return (
            <StoresToProductsToAttributes
              language={props.language}
              isServer={false}
              variant="admin-table"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "storesToProductsId",
                        method: "eq",
                        value: data.id,
                      },
                    ],
                  },
                },
              }}
            />
          );
        }}
      />
    );
  }, [props.data, props.language]);

  return (
    <ParentComponent
      {...props}
      module="ecommerce"
      name="stores-to-products"
      type="relation"
      adminForm={renderAdminForm}
      onDelete={onDelete}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-4 pt-6">
        <div className="flex flex-col gap-0.5 overflow-hidden">
          <p className="text-xs text-muted-foreground">Variant</p>
          <p className="truncate">{props.data.variant}</p>
        </div>
      </div>
    </ParentComponent>
  );
});

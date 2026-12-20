"use client";

import {
  api,
  Provider,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as EcommerceOrdersToFileStorageModuleFiles } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="ecommerce"
      name="orders-to-file-storage-module-files-to-crm-module-tasks-to-stages"
      type="relation"
      language={props.language}
      api={api}
      Provider={Provider}
      schema={insertSchema}
      variants={variants}
      data={props.data}
      initialValues={props.data ? { ...props.data } : undefined}
      invalidateOnSave={[route]}
      renderField={({ name, form }) => {
        if (name === "orderFileId") {
          return (
            <EcommerceOrdersToFileStorageModuleFiles
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        return undefined;
      }}
    />
  );
}

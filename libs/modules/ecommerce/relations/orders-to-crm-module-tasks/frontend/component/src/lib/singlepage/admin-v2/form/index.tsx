"use client";

import {
  api,
  Provider,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as CrmTask } from "@sps/crm/models/task/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as EcommerceOrder } from "@sps/ecommerce/models/order/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="ecommerce"
      name="orders-to-crm-module-tasks"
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
        if (name === "taskId") {
          return (
            <CrmTask
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "orderId") {
          return (
            <EcommerceOrder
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

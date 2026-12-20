"use client";

import {
  api,
  Provider,
} from "@sps/crm/relations/requests-to-tasks-to-stages/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/crm/relations/requests-to-tasks-to-stages/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as CrmRequest } from "@sps/crm/models/request/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="crm"
      name="requests-to-tasks-to-stages"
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
        if (name === "requestId") {
          return (
            <CrmRequest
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

"use client";

import {
  api,
  Provider,
} from "@sps/social/relations/threads-to-crm-module-tasks/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/social/relations/threads-to-crm-module-tasks/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as SocialThread } from "@sps/social/models/thread/frontend/component";
import { Component as CrmTask } from "@sps/crm/models/task/frontend/component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="social"
      name="threads-to-crm-module-tasks"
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
        if (name === "threadId") {
          return (
            <SocialThread
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "crmModuleTaskId") {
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
        return undefined;
      }}
    />
  );
}

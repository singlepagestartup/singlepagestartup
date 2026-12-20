"use client";

import {
  api,
  Provider,
} from "@sps/rbac/relations/executions-to-social-module-messages/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/rbac/relations/executions-to-social-module-messages/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as RbacExecution } from "@sps/rbac/models/execution/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as SocialMessage } from "@sps/social/models/message/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="rbac"
      name="executions-to-social-module-messages"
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
        if (name === "executionId") {
          return (
            <RbacExecution
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "socialModuleMessageId") {
          return (
            <SocialMessage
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

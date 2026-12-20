"use client";

import {
  api,
  Provider,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as RbacSubjectsToEcommerceModuleStores } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as RbacSubject } from "@sps/rbac/models/subject/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="rbac"
      name="subjects-to-ecommerce-module-stores-to-subjects"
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
        if (name === "subjectsToEcommerceModuleStoresId") {
          return (
            <RbacSubjectsToEcommerceModuleStores
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "subjectId") {
          return (
            <RbacSubject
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

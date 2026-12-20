"use client";
import { api, Provider } from "@sps/rbac/models/execution/sdk/client";
import { insertSchema, route } from "@sps/rbac/models/execution/sdk/model";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import type { IComponentProps } from "./interface";

export function Component({
  data,
  language,
  subjectAdminForm,
  billingModuleTransactionHref,
}: IComponentProps) {
  const id = data?.id;
  return (
    <SchemaForm
      data={data}
      language={language}
      module="rbac"
      name="execution"
      type="model"
      api={api}
      Provider={Provider}
      schema={insertSchema}
      invalidateOnSave={[route]}
      formSections={
        id
          ? [
              {
                id: "execution-details",
                title: "Execution details",
                content: (
                  <Execution
                    variant="admin-v2-records"
                    language={language}
                    isServer={false}
                    executionId={id}
                    subjectAdminForm={subjectAdminForm}
                    billingModuleTransactionHref={billingModuleTransactionHref}
                  />
                ),
              },
            ]
          : undefined
      }
    />
  );
}

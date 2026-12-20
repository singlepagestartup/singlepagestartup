"use client";

import {
  api,
  Provider,
} from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as RbacExecution } from "@sps/rbac/models/execution/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as BillingTransaction } from "@sps/billing/models/transaction/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="rbac"
      name="executions-to-billing-module-transactions"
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
        if (name === "billingModuleTransactionId") {
          return (
            <BillingTransaction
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

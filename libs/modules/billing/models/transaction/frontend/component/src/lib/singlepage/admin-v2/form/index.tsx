"use client";
import { api, Provider } from "@sps/billing/models/transaction/sdk/client";
import { insertSchema, route } from "@sps/billing/models/transaction/sdk/model";
import { Component as Transaction } from "@sps/billing/models/transaction/frontend/component";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const id = props.data?.id;
  return (
    <SchemaForm
      data={props.data}
      language={props.language}
      module="billing"
      name="transaction"
      type="model"
      api={api}
      Provider={Provider}
      schema={insertSchema}
      invalidateOnSave={[route]}
      formSections={
        id
          ? [
              {
                id: "details-history",
                title: "Transaction details",
                content: (
                  <Transaction
                    variant="admin-v2-details"
                    isServer={false}
                    language={props.language}
                    transactionId={id}
                  />
                ),
              },
            ]
          : undefined
      }
    />
  );
}

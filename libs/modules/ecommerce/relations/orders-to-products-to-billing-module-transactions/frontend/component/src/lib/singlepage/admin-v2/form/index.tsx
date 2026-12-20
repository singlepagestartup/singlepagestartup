"use client";

import {
  api,
  Provider,
} from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as EcommerceOrdersToProducts } from "@sps/ecommerce/relations/orders-to-products/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as BillingTransaction } from "@sps/billing/models/transaction/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="ecommerce"
      name="orders-to-products-to-billing-module-transactions"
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
        if (name === "ordersToProductsId") {
          return (
            <EcommerceOrdersToProducts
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

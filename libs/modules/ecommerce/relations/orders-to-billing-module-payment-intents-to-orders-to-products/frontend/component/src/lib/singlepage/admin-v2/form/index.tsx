"use client";

import {
  api,
  Provider,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as EcommerceOrdersToBillingModulePaymentIntents } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as EcommerceOrdersToProducts } from "@sps/ecommerce/relations/orders-to-products/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="ecommerce"
      name="orders-to-billing-module-payment-intents-to-orders-to-products"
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
        if (name === "orderPaymentAllocationId") {
          return (
            <EcommerceOrdersToBillingModulePaymentIntents
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "orderLineId") {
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
        return undefined;
      }}
    />
  );
}

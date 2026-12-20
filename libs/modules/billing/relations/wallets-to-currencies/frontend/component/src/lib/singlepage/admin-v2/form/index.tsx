"use client";

import {
  api,
  Provider,
} from "@sps/billing/relations/wallets-to-currencies/sdk/client";
import {
  insertSchema,
  route,
  variants,
} from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import { SchemaForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/schema";
import { Component as BillingWallet } from "@sps/billing/models/wallet/frontend/component/src/lib/startup/admin-v2/select-input/client";
import { Component as BillingCurrency } from "@sps/billing/models/currency/frontend/component/src/lib/startup/admin-v2/select-input/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <SchemaForm
      module="billing"
      name="wallets-to-currencies"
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
        if (name === "walletId") {
          return (
            <BillingWallet
              language={props.language}
              isServer={false}
              variant="admin-v2-select-input"
              formFieldName={name}
              form={form}
            />
          );
        }
        if (name === "currencyId") {
          return (
            <BillingCurrency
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

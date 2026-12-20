"use client";

import {
  Provider,
  api,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/client";
import { ClientSelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/client";
import { Component as ChildComponent } from "./Component";
import { variant, type IComponentProps, type IModel } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientSelectInput<IModel, typeof variant>
      Provider={Provider}
      Component={ChildComponent}
      api={api}

      {...props}
      isServer={false}
    />
  );
}

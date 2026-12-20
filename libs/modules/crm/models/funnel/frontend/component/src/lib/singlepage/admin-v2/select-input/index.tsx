"use client";
import { Provider, api } from "@sps/crm/models/funnel/sdk/client";
import { ClientSelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/client";
import { Component as ChildComponent } from "./Component";
import { variant, type IComponentProps } from "./interface";
import type { IModel } from "@sps/crm/models/funnel/sdk/model";

export function Component(props: IComponentProps) {
  return (
    <ClientSelectInput<IModel, typeof variant>
      Provider={Provider}
      Component={ChildComponent}
      api={api}
      searchField="name"
      renderField="name"
      {...props}
      isServer={false}
    />
  );
}

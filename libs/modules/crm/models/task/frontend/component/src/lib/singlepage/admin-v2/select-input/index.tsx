"use client";
import { Provider, api } from "@sps/crm/models/task/sdk/client";
import { ClientSelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/client";
import { Component as ChildComponent } from "./Component";
import { variant, type IComponentProps } from "./interface";
import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";

export function Component(props: IComponentProps) {
  return (
    <ClientSelectInput<IAdminRecord, typeof variant>
      Provider={Provider}
      Component={ChildComponent}
      api={api}
      searchField="id"
      renderField="id"
      {...props}
      isServer={false}
    />
  );
}

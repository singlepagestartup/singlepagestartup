"use client";

import { Provider, api } from "@sps/file-storage/models/file/sdk/client";
import { ClientSelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/client";
import { Component as ChildComponent } from "./Component";
import { variant, type IComponentProps, type IModel } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientSelectInput<IModel, typeof variant>
      Provider={Provider}
      Component={ChildComponent}
      api={api}
      limit={100}
      searchField="adminTitle"
      searchById={true}
      renderField="adminTitle"
      {...props}
      isServer={false}
    />
  );
}

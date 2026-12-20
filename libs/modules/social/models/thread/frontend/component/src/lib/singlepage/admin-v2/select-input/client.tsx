"use client";

import { Provider, api } from "@sps/social/models/thread/sdk/client";
import { ClientSelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/client";
import { Component as ChildComponent } from "./Component";
import { variant, type IComponentProps, type IModel } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientSelectInput<IModel, typeof variant>
      Provider={Provider}
      Component={ChildComponent}
      api={api}
      searchField="adminTitle"
      renderField="adminTitle"
      {...props}
      isServer={false}
    />
  );
}

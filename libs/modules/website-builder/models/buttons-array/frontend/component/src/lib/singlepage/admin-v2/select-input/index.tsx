import {
  Provider,
  api as clientApi,
} from "@sps/website-builder/models/buttons-array/sdk/client";
import { api as serverApi } from "@sps/website-builder/models/buttons-array/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input";
import { Component as ChildComponent } from "./Component";
import { Component as ClientComponent } from "./client";

export function Component(props: IComponentProps) {
  if (!props.isServer) return <ClientComponent {...props} />;

  return (
    <ParentComponent
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      searchField="adminTitle"
      renderField="adminTitle"
      {...props}
    />
  );
}

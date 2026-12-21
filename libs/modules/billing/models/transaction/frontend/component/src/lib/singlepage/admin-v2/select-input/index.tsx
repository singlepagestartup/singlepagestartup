import {
  Provider,
  api as clientApi,
} from "@sps/billing/models/transaction/sdk/client";
import { api as serverApi } from "@sps/billing/models/transaction/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input";
import { Component as ChildComponent } from "./Component";
import { Component as ClientComponent } from "./client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  if (!props.isServer) return <ClientComponent {...props} />;

  return (
    <ParentComponent
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      searchField="purpose"
      renderField="purpose"
      {...props}
    />
  );
}

import {
  Provider,
  api as clientApi,
} from "@sps/ecommerce/relations/categories-to-website-builder-module-widgets/sdk/client";
import { api as serverApi } from "@sps/ecommerce/relations/categories-to-website-builder-module-widgets/sdk/server";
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
      {...props}
    />
  );
}

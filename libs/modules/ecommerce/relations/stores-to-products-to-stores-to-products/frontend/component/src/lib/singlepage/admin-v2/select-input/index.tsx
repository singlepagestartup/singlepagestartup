import {
  Provider,
  api as clientApi,
} from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/client";
import { api as serverApi } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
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

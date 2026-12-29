import { Provider } from "@sps/ecommerce/relations/stores-to-products/sdk/client";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/find-by-id";
import { Component as Client } from "./client";
import { Component as Server } from "./server";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      Client={Client}
      Server={Server}
      Provider={Provider}
      {...props}
    />
  );
}

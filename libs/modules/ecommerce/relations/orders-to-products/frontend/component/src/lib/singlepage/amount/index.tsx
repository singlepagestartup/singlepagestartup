import { Provider } from "@sps/ecommerce/relations/orders-to-products/sdk/client";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import type { IComponentProps } from "./interface";
import Client from "./client";
import Server from "./server";

export function Component(props: IComponentProps) {
  return (
    <Reader<IComponentProps>
      Component={props.isServer ? Server : Client}
      Provider={Provider}
      componentProps={props}
    />
  );
}

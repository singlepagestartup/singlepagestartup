import {
  Provider,
  api as clientApi,
} from "@sps/host/relations/layouts-to-widgets/sdk/client";
import { api as serverApi } from "@sps/host/relations/layouts-to-widgets/sdk/server";
import { type IComponentProps, type IModel, variant } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "../default/Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent<IModel, typeof variant, IComponentProps>
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
    />
  );
}

export { variant } from "./interface";

import {
  Provider,
  api as clientApi,
} from "@sps/broadcast/models/channel/sdk/client";
import { api as serverApi } from "@sps/broadcast/models/channel/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps, IModel } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent<IModel, IComponentProps["variant"], IComponentProps>
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      Skeleton={props.skeleton ?? <></>}
      {...props}
    />
  );
}

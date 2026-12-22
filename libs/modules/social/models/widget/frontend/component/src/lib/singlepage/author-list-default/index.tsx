import {
  Provider,
  api as clientApi,
} from "@sps/social/models/widget/sdk/client";
import { api as serverApi } from "@sps/social/models/widget/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps, IModel } from "./interface";
import { Skeleton } from "./Skeleton";
export function Component(props: IComponentProps) {
  return (
    <ParentComponent<IModel, IComponentProps["variant"], IComponentProps>
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
      Skeleton={<Skeleton />}
    />
  );
}

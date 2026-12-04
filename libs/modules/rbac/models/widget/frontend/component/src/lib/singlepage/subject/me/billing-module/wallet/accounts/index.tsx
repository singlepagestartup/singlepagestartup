import { Provider, api as clientApi } from "@sps/rbac/models/widget/sdk/client";
import { api as serverApi } from "@sps/rbac/models/widget/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Skeleton } from "./Skeleton";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      Component={ChildComponent as any}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      Skeleton={<Skeleton />}
      {...props}
    />
  );
}

export { type IModel } from "@sps/rbac/models/widget/sdk/model";

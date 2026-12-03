import {
  Provider,
  api as clientApi,
} from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { api as serverApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { IComponentProps, IModel } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/form";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
      data={props.data as IModel | undefined}
    />
  );
}

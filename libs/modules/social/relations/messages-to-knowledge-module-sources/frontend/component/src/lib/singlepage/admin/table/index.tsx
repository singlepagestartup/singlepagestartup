import {
  Provider,
  api as clientApi,
} from "@sps/social/relations/messages-to-knowledge-module-sources/sdk/client";
import { api as serverApi } from "@sps/social/relations/messages-to-knowledge-module-sources/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="messages-to-knowledge-module-sources"
      type="relation"
      module="social"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      {...props}
    />
  );
}

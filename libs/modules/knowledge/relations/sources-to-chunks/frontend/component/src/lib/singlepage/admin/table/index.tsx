import {
  Provider,
  api as sourcesToChunksClientApi,
} from "@sps/knowledge/relations/sources-to-chunks/sdk/client";
import { api as sourcesToChunksServerApi } from "@sps/knowledge/relations/sources-to-chunks/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="sources-to-chunks"
      type="relation"
      module="knowledge"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={sourcesToChunksClientApi}
      serverApi={sourcesToChunksServerApi}
      {...props}
    />
  );
}

import {
  api as clientApi,
  Provider,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/client";
import { api as serverApi } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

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

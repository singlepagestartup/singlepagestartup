import {
  Provider,
  api as clientApi,
} from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/client";
import { api as serverApi } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/server";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/default";
import { Component as ChildComponent } from "./Component";
import { type IComponentProps, type IModel, variant } from "./interface";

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

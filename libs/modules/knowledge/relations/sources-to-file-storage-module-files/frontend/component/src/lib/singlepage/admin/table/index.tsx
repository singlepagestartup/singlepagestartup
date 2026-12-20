import {
  Provider,
  api as sourcesToFileStorageModuleFilesClientApi,
} from "@sps/knowledge/relations/sources-to-file-storage-module-files/sdk/client";
import { api as sourcesToFileStorageModuleFilesServerApi } from "@sps/knowledge/relations/sources-to-file-storage-module-files/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="sources-to-file-storage-module-files"
      type="relation"
      module="knowledge"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={sourcesToFileStorageModuleFilesClientApi}
      serverApi={sourcesToFileStorageModuleFilesServerApi}
      {...props}
    />
  );
}

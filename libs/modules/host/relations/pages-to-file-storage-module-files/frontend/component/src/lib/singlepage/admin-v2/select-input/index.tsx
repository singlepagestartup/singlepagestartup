import {
  Provider,
  api as pagesToFileStorageModuleFilesClientApi,
} from "@sps/host/relations/pages-to-file-storage-module-files/sdk/client";
import { api as pagesToFileStorageModuleFilesServerApi } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      Component={ChildComponent}
      Provider={Provider}
      clientApi={pagesToFileStorageModuleFilesClientApi}
      serverApi={pagesToFileStorageModuleFilesServerApi}
      {...props}
    />
  );
}

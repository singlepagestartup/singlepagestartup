import {
  Provider,
  api as pagesToFileStorageModuleFilesClientApi,
} from "@sps/host/relations/pages-to-file-storage-module-files/sdk/client";
import { api as pagesToFileStorageModuleFilesServerApi } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";
import { insertSchema } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="host"
      name="pages-to-file-storage-module-files"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={pagesToFileStorageModuleFilesClientApi}
      serverApi={pagesToFileStorageModuleFilesServerApi}
      adminForm={() => (
        <AdminForm
          language={props.language}
          isServer={false}
          variant="admin-form"
        />
      )}
      {...props}
    />
  );
}

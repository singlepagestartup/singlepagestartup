import {
  Provider,
  api as pagesToFileStorageModuleFilesClientApi,
} from "@sps/host/relations/pages-to-file-storage-module-files/sdk/client";
import { api as pagesToFileStorageModuleFilesServerApi } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/server";
import { insertSchema } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";
import { PageCover } from "./PageCover";

export function Component(props: IComponentProps) {
  const scope = props.relationTable?.scope;
  const table = (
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
          variant="admin-v2-form"
        />
      )}
      {...props}
    />
  );

  if (scope?.module !== "host" || scope.name !== "page" || !scope.id) {
    return table;
  }

  return (
    <div className="space-y-4">
      <PageCover key={scope.id} pageId={scope.id} language={props.language} />
      {table}
    </div>
  );
}

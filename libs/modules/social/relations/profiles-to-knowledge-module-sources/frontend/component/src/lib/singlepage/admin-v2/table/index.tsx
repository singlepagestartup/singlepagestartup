import {
  Provider,
  api as profilesToKnowledgeModuleSourcesClientApi,
} from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/client";
import { api as profilesToKnowledgeModuleSourcesServerApi } from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/server";
import { insertSchema } from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="social"
      name="profiles-to-knowledge-module-sources"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={profilesToKnowledgeModuleSourcesClientApi}
      serverApi={profilesToKnowledgeModuleSourcesServerApi}
      {...props}
    />
  );
}

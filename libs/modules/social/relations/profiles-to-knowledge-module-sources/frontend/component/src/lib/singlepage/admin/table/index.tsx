import {
  Provider,
  api as profilesToKnowledgeModuleSourcesClientApi,
} from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/client";
import { api as profilesToKnowledgeModuleSourcesServerApi } from "@sps/social/relations/profiles-to-knowledge-module-sources/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="profiles-to-knowledge-module-sources"
      type="relation"
      module="social"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={profilesToKnowledgeModuleSourcesClientApi}
      serverApi={profilesToKnowledgeModuleSourcesServerApi}
      {...props}
    />
  );
}

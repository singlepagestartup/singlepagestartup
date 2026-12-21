import {
  Provider,
  api as skillsToKnowledgeModuleSourcesClientApi,
} from "@sps/social/relations/skills-to-knowledge-module-sources/sdk/client";
import { api as skillsToKnowledgeModuleSourcesServerApi } from "@sps/social/relations/skills-to-knowledge-module-sources/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="skills-to-knowledge-module-sources"
      type="relation"
      module="social"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={skillsToKnowledgeModuleSourcesClientApi}
      serverApi={skillsToKnowledgeModuleSourcesServerApi}
      {...props}
    />
  );
}

import {
  Provider,
  api as profilesToSkillsClientApi,
} from "@sps/social/relations/profiles-to-skills/sdk/client";
import { api as profilesToSkillsServerApi } from "@sps/social/relations/profiles-to-skills/sdk/server";
import { insertSchema } from "@sps/social/relations/profiles-to-skills/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="social"
      name="profiles-to-skills"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={profilesToSkillsClientApi}
      serverApi={profilesToSkillsServerApi}
      {...props}
    />
  );
}

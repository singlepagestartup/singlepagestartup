import {
  Provider,
  api as profilesToSkillsClientApi,
} from "@sps/social/relations/profiles-to-skills/sdk/client";
import { api as profilesToSkillsServerApi } from "@sps/social/relations/profiles-to-skills/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="profiles-to-skills"
      type="relation"
      module="social"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={profilesToSkillsClientApi}
      serverApi={profilesToSkillsServerApi}
      {...props}
    />
  );
}

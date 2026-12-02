import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/panel/Component";
import { Component as Identity } from "./identity/Component";
import { Component as Permission } from "./permission/Component";
import { Component as Role } from "./role/Component";
import { Component as Action } from "./action/Component";
import { Component as Subject } from "./subject/Component";
import { Component as Widget } from "./widget/Component";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";

function ExecutionRecords({ language }: { language: string }) {
  return (
    <Execution
      language={language}
      isServer={false}
      variant="admin-v2-records"
    />
  );
}

export function Component(props: IComponentProps) {
  const models = [
    {
      name: "execution",
      Comp: ExecutionRecords,
    },
    {
      name: "identity",
      Comp: Identity,
    },
    {
      name: "permission",
      Comp: Permission,
    },
    {
      name: "role",
      Comp: Role,
    },
    {
      name: "action",
      Comp: Action,
    },
    {
      name: "subject",
      Comp: Subject,
    },
    {
      name: "widget",
      Comp: Widget,
    },
  ];

  return (
    <ParentComponent
      language={props.language}
      isServer={props.isServer}
      models={models}
      name="admin-panel"
      module="rbac"
    />
  );
}

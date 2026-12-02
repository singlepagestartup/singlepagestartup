import {
  Provider,
  api as clientApi,
} from "@sps/crm/relations/forms-to-requests/sdk/client";
import { api as serverApi } from "@sps/crm/relations/forms-to-requests/sdk/server";
import { insertSchema } from "@sps/crm/relations/forms-to-requests/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="crm"
      name="forms-to-requests"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      adminForm={(props) => {
        return (
          <AdminForm
            language={props.language}
            isServer={props.isServer}
            variant="admin-form"
          />
        );
      }}
      {...props}
    />
  );
}

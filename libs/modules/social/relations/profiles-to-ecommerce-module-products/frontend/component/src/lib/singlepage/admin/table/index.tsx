import {
  Provider,
  api as clientApi,
} from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/client";
import { api as serverApi } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/server";
import { insertSchema } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="social"
      name="profiles-to-ecommerce-module-products"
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

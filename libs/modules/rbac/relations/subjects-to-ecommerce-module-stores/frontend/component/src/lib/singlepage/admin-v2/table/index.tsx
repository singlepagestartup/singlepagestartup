import {
  Provider,
  api as subjectsToEcommerceModuleStoresClientApi,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/client";
import { api as subjectsToEcommerceModuleStoresServerApi } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/server";
import { insertSchema } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="rbac"
      name="subjects-to-ecommerce-module-stores"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={subjectsToEcommerceModuleStoresClientApi}
      serverApi={subjectsToEcommerceModuleStoresServerApi}
      {...props}
    />
  );
}

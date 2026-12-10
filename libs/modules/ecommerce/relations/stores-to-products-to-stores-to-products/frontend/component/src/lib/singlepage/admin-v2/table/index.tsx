import {
  Provider,
  api as clientApi,
} from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/client";
import { api as serverApi } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/server";
import { insertSchema } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";
import { Component as AdminForm } from "../form";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="ecommerce"
      name="stores-to-products-to-stores-to-products"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      adminForm={(adminFormProps) => {
        return (
          <AdminForm
            language={props.language}
            isServer={adminFormProps.isServer}
            variant="admin-v2-form"
            apiProps={props.apiProps}
          />
        );
      }}
      {...props}
    />
  );
}

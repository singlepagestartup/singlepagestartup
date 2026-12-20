import {
  Provider,
  api as widgetsToEcommerceModuleWidgetsClientApi,
} from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/client";
import { api as widgetsToEcommerceModuleWidgetsServerApi } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="widgets-to-ecommerce-module-widgets"
      type="relation"
      module="rbac"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={widgetsToEcommerceModuleWidgetsClientApi}
      serverApi={widgetsToEcommerceModuleWidgetsServerApi}
      {...props}
    />
  );
}

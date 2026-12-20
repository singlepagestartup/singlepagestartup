import {
  Provider,
  api as widgetsToWebsiteBuilderModuleWidgetsClientApi,
} from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/client";
import { api as widgetsToWebsiteBuilderModuleWidgetsServerApi } from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/server";
import { insertSchema } from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/model";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      module="social"
      name="widgets-to-website-builder-module-widgets"
      type="relation"
      searchableFields={Object.keys(insertSchema.shape)}
      Component={ChildComponent}
      Provider={Provider}
      clientApi={widgetsToWebsiteBuilderModuleWidgetsClientApi}
      serverApi={widgetsToWebsiteBuilderModuleWidgetsServerApi}
      {...props}
    />
  );
}

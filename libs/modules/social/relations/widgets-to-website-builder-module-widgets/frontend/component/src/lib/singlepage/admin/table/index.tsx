import {
  Provider,
  api as widgetsToWebsiteBuilderModuleWidgetsClientApi,
} from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/client";
import { api as widgetsToWebsiteBuilderModuleWidgetsServerApi } from "@sps/social/relations/widgets-to-website-builder-module-widgets/sdk/server";
import { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/shared-frontend-components/singlepage/admin/table";
import { Component as ChildComponent } from "./Component";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      name="widgets-to-website-builder-module-widgets"
      type="relation"
      module="social"
      Component={ChildComponent}
      Provider={Provider}
      clientApi={widgetsToWebsiteBuilderModuleWidgetsClientApi}
      serverApi={widgetsToWebsiteBuilderModuleWidgetsServerApi}
      {...props}
    />
  );
}

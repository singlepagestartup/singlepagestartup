import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      className={props.className}
      apiProps={props.apiProps}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
      widgetsToWebsiteBuilderModuleWidgets={
        props.widgetsToWebsiteBuilderModuleWidgets
      }
      widgetsToEcommerceModuleWidgets={props.widgetsToEcommerceModuleWidgets}
      widgetsToCrmModuleWidgets={props.widgetsToCrmModuleWidgets}
    />
  );
}

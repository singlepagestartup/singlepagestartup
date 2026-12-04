import type { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      apiProps={props.apiProps}
      className={props.className}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
      widgetsToArticles={props.widgetsToArticles}
      widgetsToCategories={props.widgetsToCategories}
      widgetsToWebsiteBuilderModuleWidgets={
        props.widgetsToWebsiteBuilderModuleWidgets
      }
    />
  );
}

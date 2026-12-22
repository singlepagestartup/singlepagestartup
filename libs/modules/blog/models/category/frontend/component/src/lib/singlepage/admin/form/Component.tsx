import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      categoriesToArticles={props.categoriesToArticles}
      widgetsToCategories={props.widgetsToCategories}
      categoriesToWebsiteBuilderModuleWidgets={
        props.categoriesToWebsiteBuilderModuleWidgets
      }
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}

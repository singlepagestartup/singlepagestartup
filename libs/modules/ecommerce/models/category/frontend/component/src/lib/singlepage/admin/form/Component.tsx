import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      categoriesToWebsiteBuilderModuleWidgets={
        props.categoriesToWebsiteBuilderModuleWidgets
      }
      categoriesToProducts={props.categoriesToProducts}
      categoriesToFileStorageModuleWidgets={
        props.categoriesToFileStorageModuleWidgets
      }
      widgetsToCategories={props.widgetsToCategories}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}

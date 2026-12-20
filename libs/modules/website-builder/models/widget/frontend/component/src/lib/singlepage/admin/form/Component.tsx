import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      categoriesToWebsiteBuilderModuleWidgets={
        props.categoriesToWebsiteBuilderModuleWidgets
      }
      widgetsToButtonsArrays={props.widgetsToButtonsArrays}
      widgetsToFeatures={props.widgetsToFeatures}
      widgetsToFileStorageModuleFiles={props.widgetsToFileStorageModuleFiles}
      widgetsToLogotypes={props.widgetsToLogotypes}
      widgetsToSliders={props.widgetsToSliders}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}

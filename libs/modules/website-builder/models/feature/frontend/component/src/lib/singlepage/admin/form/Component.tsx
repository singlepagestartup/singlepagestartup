import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      featuresToFileStorageModuleWidgets={
        props.featuresToFileStorageModuleWidgets
      }
      featuresToButtonsArrays={props.featuresToButtonsArrays}
      widgetsToFeatures={props.widgetsToFeatures}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}

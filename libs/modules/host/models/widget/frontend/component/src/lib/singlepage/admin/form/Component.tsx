import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      pagesToWidgets={props.pagesToWidgets}
      layoutsToWidgets={props.layoutsToWidgets}
      widgetsToExternalModules={props.widgetsToExternalModules}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}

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
      indexingHref={props.indexingHref}
      pagesToLayouts={props.pagesToLayouts}
      pagesToMetadata={props.pagesToMetadata}
      pagesToWidgets={props.pagesToWidgets}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
    />
  );
}

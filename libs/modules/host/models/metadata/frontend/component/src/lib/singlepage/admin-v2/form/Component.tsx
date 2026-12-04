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
      preview={props.preview}
      metadataToFileStorageModuleFiles={props.metadataToFileStorageModuleFiles}
      pagesToMetadata={props.pagesToMetadata}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
    />
  );
}

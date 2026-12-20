import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISectionAssetsProps } from "./interface";

export { Select } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onRemove={props.onRemove}
      section={props.section}
      fileIds={props.fileIds}
      onAttach={props.onAttach}
      initialExpanded={props.initialExpanded}
      pendingFileId={props.pendingFileId}
      errorMessage={props.errorMessage}
      statusMessage={props.statusMessage}
    />
  );
}

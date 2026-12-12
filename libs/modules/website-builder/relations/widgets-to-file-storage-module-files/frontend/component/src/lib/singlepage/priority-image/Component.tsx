import { Component as WidgetsToFileStorageModuleFiles } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <WidgetsToFileStorageModuleFiles
      {...props}
      variant="default"
      prioritizeImage
    />
  );
}

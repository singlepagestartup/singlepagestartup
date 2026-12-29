import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="host"
      data-relation="metadata-to-file-storage-module-files"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <FileStorageModuleFile
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.fileStorageModuleFileId}
      >
        {({ data: entity }) =>
          entity ? (
            <FileStorageModuleFile
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            >
              {props.children}
            </FileStorageModuleFile>
          ) : null
        }
      </FileStorageModuleFile>
    </div>
  );
}

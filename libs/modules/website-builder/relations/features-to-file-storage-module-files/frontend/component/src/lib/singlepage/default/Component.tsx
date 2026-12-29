import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="features-to-file-storage-module-files"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <FileStorageModuleFile
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.fileStorageModuleFileId}
      >
        {({ data: entity }) =>
          entity ? (
            <FileStorageModuleFile
              key={entity.id}
              isServer={props.isServer}
              dataSource="props"
              data={entity}
              variant={entity.variant as any}
              language={props.language}
            />
          ) : null
        }
      </FileStorageModuleFile>
    </div>
  );
}

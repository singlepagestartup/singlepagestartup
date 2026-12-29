import { IComponentPropsExtended } from "./interface";
import type { IComponentPropsExtended as ICoverComponentPropsExtended } from "../cover/interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";

export function Component(
  props: IComponentPropsExtended | ICoverComponentPropsExtended,
) {
  return (
    <div
      data-module="host"
      data-relation="pages-to-file-storage-module-files"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <FileStorageModuleFile
        variant="find-by-id"
        language={props.language}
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

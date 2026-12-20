import type { IComponentPropsExtended } from "./interface";
import type { IComponentPropsExtended as IPriorityImageProps } from "../priority-image/interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";

export function Component(
  props: IComponentPropsExtended | IPriorityImageProps,
) {
  return (
    <div
      data-module="website-builder"
      data-relation="widgets-to-file-storage-module-files"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <FileStorageModuleFile
        language={props.language}
        isServer={props.isServer}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "eq",
                  value: props.data.fileStorageModuleFileId,
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity) => {
            return (
              <FileStorageModuleFile
                key={entity.id}
                isServer={props.isServer}
                variant={entity.variant as any}
                dataSource="props"
                data={entity}
                language={props.language}
                {...(entity.variant === "default" &&
                props.variant === "priority-image"
                  ? { prioritizeImage: true }
                  : {})}
              />
            );
          });
        }}
      </FileStorageModuleFile>
    </div>
  );
}

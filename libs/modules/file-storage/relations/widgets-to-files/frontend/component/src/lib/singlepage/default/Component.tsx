import { cn } from "@sps/shared-frontend-client-utils";
import { IComponentPropsExtended } from "./interface";
import { Component as File } from "@sps/file-storage/models/file/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="file-storage"
      data-relation="widgets-to-files"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <File
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.fileId}
      >
        {({ data: entity }) =>
          entity ? (
            <File
              key={entity.id}
              isServer={props.isServer}
              data={entity}
              variant={entity.variant as any}
              language={props.language}
            />
          ) : null
        }
      </File>
    </div>
  );
}

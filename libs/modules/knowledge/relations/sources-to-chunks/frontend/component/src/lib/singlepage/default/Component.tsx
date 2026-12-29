import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Chunk } from "@sps/knowledge/models/chunk/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="knowledge"
      data-relation="sources-to-chunks"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <Chunk
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.chunkId}
      >
        {({ data: entity }) =>
          entity ? (
            <Chunk
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Chunk>
    </div>
  );
}

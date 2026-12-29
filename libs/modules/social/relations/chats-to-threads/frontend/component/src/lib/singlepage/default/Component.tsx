import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Thread } from "@sps/social/models/thread/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="chats-to-threads"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Thread
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.threadId}
      >
        {({ data: entity }) =>
          entity ? (
            <Thread
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Thread>
    </div>
  );
}

import { IComponentPropsExtended } from "./interface";
import { Component as Chat } from "@sps/social/models/chat/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-actions"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Chat
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.actionId}
      >
        {({ data: entity }) =>
          entity ? (
            <Chat
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Chat>
    </div>
  );
}

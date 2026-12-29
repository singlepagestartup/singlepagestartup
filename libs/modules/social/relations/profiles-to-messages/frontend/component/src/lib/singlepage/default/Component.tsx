import { IComponentPropsExtended } from "./interface";
import { Component as Message } from "@sps/social/models/message/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-messages"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Message
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.messageId}
      >
        {({ data: entity }) =>
          entity ? (
            <Message
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Message>
    </div>
  );
}

import { IComponentPropsExtended } from "./interface";
import { Component as Notification } from "@sps/notification/models/notification/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="notification"
      data-relation="notifications-to-templates"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Notification
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.notificationId}
      >
        {({ data: entity }) =>
          entity ? (
            <Notification
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          ) : null
        }
      </Notification>
    </div>
  );
}

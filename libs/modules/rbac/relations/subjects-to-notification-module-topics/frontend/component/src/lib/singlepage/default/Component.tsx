import { cn } from "@sps/shared-frontend-client-utils";
import { IComponentPropsExtended } from "./interface";
import { Component as NotificationModuleTopic } from "@sps/notification/models/topic/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="subjects-to-notification-module-topics"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <NotificationModuleTopic
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.notificationModuleTopicId}
      >
        {({ data: entity }) =>
          entity ? (
            <NotificationModuleTopic
              language={props.language}
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
            />
          ) : null
        }
      </NotificationModuleTopic>
    </div>
  );
}

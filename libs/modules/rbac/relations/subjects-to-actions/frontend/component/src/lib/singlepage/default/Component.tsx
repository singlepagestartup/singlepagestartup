import { cn } from "@sps/shared-frontend-client-utils";
import { IComponentPropsExtended } from "./interface";
import { Component as Action } from "@sps/rbac/models/action/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-relation="subjects-to-actions"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Action
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.actionId}
      >
        {({ data: entity }) =>
          entity ? (
            <Action
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Action>
    </div>
  );
}

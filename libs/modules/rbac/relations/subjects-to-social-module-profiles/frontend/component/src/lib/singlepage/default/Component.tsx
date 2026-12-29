import type { IComponentPropsExtended as IAssistantProps } from "../assistant/interface";
import type { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as SocialModuleProfile } from "@sps/social/models/profile/frontend/component";

export function Component(props: IComponentPropsExtended | IAssistantProps) {
  return (
    <div
      data-module="rbac"
      data-relation="subjects-to-social-module-profiles"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <SocialModuleProfile
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.socialModuleProfileId}
      >
        {({ data: entity }) =>
          entity ? (
            <SocialModuleProfile
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              {...(entity.variant === "default" && {
                dataSource: "props" as const,
              })}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </SocialModuleProfile>
    </div>
  );
}

import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Skill } from "@sps/social/models/skill/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-skills"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <Skill
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.skillId}
      >
        {({ data: entity }) =>
          entity ? (
            <Skill
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Skill>
    </div>
  );
}

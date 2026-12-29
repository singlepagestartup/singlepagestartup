import { IComponentPropsExtended } from "./interface";
import { Component as Logotype } from "@sps/website-builder/models/logotype/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="widgets-to-logotypes"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Logotype
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.logotypeId}
      >
        {({ data: entity }) =>
          entity ? (
            <Logotype
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Logotype>
    </div>
  );
}

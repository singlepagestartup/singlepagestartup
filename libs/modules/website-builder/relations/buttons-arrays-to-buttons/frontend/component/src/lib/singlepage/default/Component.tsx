import { IComponentPropsExtended } from "./interface";
import { Component as Button } from "@sps/website-builder/models/button/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="buttons-arrays-to-buttons"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Button
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.buttonId}
      >
        {({ data: entity }) =>
          entity ? (
            <Button
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Button>
    </div>
  );
}

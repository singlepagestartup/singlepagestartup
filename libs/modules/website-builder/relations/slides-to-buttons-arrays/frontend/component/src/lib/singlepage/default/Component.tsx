import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as ButtonsArray } from "@sps/website-builder/models/buttons-array/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="slides-to-buttons-arrays"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <ButtonsArray
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.buttonsArrayId}
      >
        {({ data: entity }) =>
          entity ? (
            <ButtonsArray
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </ButtonsArray>
    </div>
  );
}

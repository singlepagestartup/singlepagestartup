import { IComponentPropsExtended } from "./interface";
import { Component as Slider } from "@sps/website-builder/models/slider/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="widgets-to-sliders"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Slider
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.sliderId}
      >
        {({ data: entity }) =>
          entity ? (
            <Slider
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Slider>
    </div>
  );
}

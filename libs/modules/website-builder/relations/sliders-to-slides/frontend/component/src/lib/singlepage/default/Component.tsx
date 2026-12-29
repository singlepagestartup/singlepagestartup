import { IComponentPropsExtended } from "./interface";
import { Component as Slide } from "@sps/website-builder/models/slide/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-relation="sliders-to-slides"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Slide
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.slideId}
      >
        {({ data: entity }) =>
          entity ? (
            <Slide
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Slide>
    </div>
  );
}

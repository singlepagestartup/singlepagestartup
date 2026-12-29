import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Widget } from "@sps/host/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="host"
      data-relation="pages-to-widgets"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Widget
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.widgetId}
      >
        {({ data: entity }) =>
          entity ? (
            <Widget
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              url={props.url}
              language={props.language}
            />
          ) : null
        }
      </Widget>
    </div>
  );
}

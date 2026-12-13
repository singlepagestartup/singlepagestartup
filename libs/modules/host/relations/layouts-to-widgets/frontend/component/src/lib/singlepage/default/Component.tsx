import type { IComponentPropsExtended as IAdditionalProps } from "../additional/interface";
import type { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Widget } from "@sps/host/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended | IAdditionalProps) {
  return (
    <div
      data-module="host"
      data-relation="layouts-to-widgets"
      data-id={props.data?.id || ""}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      {props.children ?? (
        <Widget
          language={props.language}
          isServer={props.isServer}
          variant="find"
          apiProps={{
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "eq",
                    value: props.data.widgetId,
                  },
                ],
              },
            },
          }}
        >
          {({ data }) => {
            return data?.map((entity) => {
              return (
                <Widget
                  key={entity.id}
                  isServer={props.isServer}
                  variant={entity.variant as any}
                  {...(entity.variant === "default" && {
                    dataSource: "props" as const,
                  })}
                  data={entity}
                  language={props.language}
                />
              );
            });
          }}
        </Widget>
      )}
    </div>
  );
}

import { IExternalWidgetProps } from "../interface";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import { Component as Widget } from "./widget";

export function Component(props: IExternalWidgetProps) {
  return (
    <WebsiteBuilderModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find"
      skeleton={props.skeleton}
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "eq",
                value: props.data.externalWidgetId,
              },
            ],
          },
        },
      }}
    >
      {({ data }) => {
        return data?.map((entity) => {
          return (
            <WebsiteBuilderModuleWidget
              key={entity.id}
              isServer={props.isServer}
              data={entity}
              variant={entity.variant as any}
              dataSource="props"
              language={props.language}
            >
              <Widget
                {...props}
                data={entity}
                variant={entity.variant as any}
              />
            </WebsiteBuilderModuleWidget>
          );
        });
      }}
    </WebsiteBuilderModuleWidget>
  );
}

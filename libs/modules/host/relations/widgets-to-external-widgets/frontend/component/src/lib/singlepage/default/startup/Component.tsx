import { IExternalWidgetProps } from "../interface";
import { Component as StartupModuleWidget } from "@sps/startup/models/widget/frontend/component";
import { Component as Widget } from "./widget";
import type { IComponentProps as IWidgetProps } from "./widget/interface";

export function Component(props: IExternalWidgetProps) {
  return (
    <StartupModuleWidget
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
            <StartupModuleWidget
              key={entity.id}
              isServer={props.isServer}
              data={entity}
              language={props.language}
              variant={entity.variant as any}
            >
              <Widget
                {...props}
                data={entity}
                variant={entity.variant as IWidgetProps["variant"]}
              />
            </StartupModuleWidget>
          );
        });
      }}
    </StartupModuleWidget>
  );
}

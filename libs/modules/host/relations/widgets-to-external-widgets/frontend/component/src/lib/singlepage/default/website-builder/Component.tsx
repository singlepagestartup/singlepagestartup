import { IExternalWidgetProps } from "../interface";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import { Component as Widget } from "./widget";

export function Component(props: IExternalWidgetProps) {
  return (
    <WebsiteBuilderModuleWidget
      language={props.language}
      isServer={props.isServer}
      variant="find-by-id"
      skeleton={props.skeleton}
      id={props.data.externalWidgetId}
    >
      {({ data: entity }) =>
        entity ? (
          <WebsiteBuilderModuleWidget
            key={entity.id}
            isServer={props.isServer}
            data={entity}
            variant={entity.variant as any}
            dataSource="props"
            language={props.language}
          >
            <Widget {...props} data={entity} variant={entity.variant as any} />
          </WebsiteBuilderModuleWidget>
        ) : null
      }
    </WebsiteBuilderModuleWidget>
  );
}

import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="crm"
      data-relation="widgets-to-website-builder-module-widgets"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <WebsiteBuilderModuleWidget
        language={props.language}
        isServer={props.isServer}
        variant="find-by-id"
        id={props.data.websiteBuilderModuleWidgetId}
      >
        {({ data: entity }) =>
          entity ? (
            <WebsiteBuilderModuleWidget
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            >
              {props.children}
            </WebsiteBuilderModuleWidget>
          ) : null
        }
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

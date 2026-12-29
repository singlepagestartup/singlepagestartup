import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="widgets-to-website-builder-module-widgets"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <WebsiteBuilderModuleWidget
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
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
              footer={props.footer}
            >
              {props.children}
            </WebsiteBuilderModuleWidget>
          ) : null
        }
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

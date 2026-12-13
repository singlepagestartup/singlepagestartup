import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/social/relations/widgets-to-website-builder-module-widgets/frontend/component";
import type { IViewProps } from "./interface";

export function Component(props: IViewProps) {
  return (
    <div
      data-module="social"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className={props.className}
    >
      {props.widgetsToWebsiteBuilderModuleWidgets?.map((link) => (
        <WidgetsToWebsiteBuilderModuleWidgets
          key={link.id}
          isServer={props.isServer}
          variant="default"
          dataSource="props"
          data={link}
          language={props.language}
          footer={props.footer}
        >
          {props.children}
        </WidgetsToWebsiteBuilderModuleWidgets>
      ))}
    </div>
  );
}

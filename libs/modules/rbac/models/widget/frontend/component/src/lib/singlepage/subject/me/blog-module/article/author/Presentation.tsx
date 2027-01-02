import type { ReactNode } from "react";
import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { articleEditorText } from "./dictionary";

interface IPresentationProps {
  widgetId: string;
  isServer: boolean;
  language: string;
  variant: string;
  children: ReactNode;
}

export function Presentation(props: IPresentationProps) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-id={props.widgetId}
      data-variant={props.variant}
      className="w-full min-w-0"
    >
      <WidgetsToWebsiteBuilderModuleWidgets
        variant="find"
        isServer={props.isServer}
        language={props.language}
        apiProps={{
          params: {
            filters: {
              and: [
                { column: "widgetId", method: "eq", value: props.widgetId },
              ],
            },
          },
        }}
      >
        {({ data }) =>
          data?.length === 1 ? (
            <WidgetsToWebsiteBuilderModuleWidgets
              variant="default"
              dataSource="props"
              isServer={props.isServer}
              language={props.language}
              data={data[0]}
            >
              {props.children}
            </WidgetsToWebsiteBuilderModuleWidgets>
          ) : (
            <p role="alert">{articleEditorText(props.language).unavailable}</p>
          )
        }
      </WidgetsToWebsiteBuilderModuleWidgets>
    </div>
  );
}

"use client";

import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/social/relations/widgets-to-website-builder-module-widgets/frontend/component";

import { Component as ParentComponent } from "@sps/social/models/widget/frontend/component";

export function Component({ language }: { language: string }) {
  return (
    <ParentComponent
      language={language}
      isServer={false}
      variant="admin-table"
      adminForm={(props) => {
        return (
          <ParentComponent
            language={props.language}
            isServer={false}
            data={props.data}
            variant="admin-form"
            widgetsToWebsiteBuilderModuleWidgets={({ data }) =>
              data ? (
                <WidgetsToWebsiteBuilderModuleWidgets
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          { column: "widgetId", method: "eq", value: data.id },
                        ],
                      },
                    },
                  }}
                />
              ) : null
            }
          />
        );
      }}
    />
  );
}

"use client";

import { Component as ParentComponent } from "@sps/host/models/layout/frontend/component";
import { Component as LayoutsToWidgets } from "@sps/host/relations/layouts-to-widgets/frontend/component";
import { Component as PagesToLayouts } from "@sps/host/relations/pages-to-layouts/frontend/component";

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
            layoutsToWidgets={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <LayoutsToWidgets
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "layoutId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            pagesToLayouts={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <PagesToLayouts
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "layoutId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
          />
        );
      }}
    />
  );
}

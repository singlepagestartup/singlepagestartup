"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/notification/models/template/frontend/component";
import { Component as NotificationsToTemplates } from "@sps/notification/relations/notifications-to-templates/frontend/component";

export function Component({ language }: IComponentProps) {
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
            notificationsToTemplates={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <NotificationsToTemplates
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "templateId",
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

"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/crm/models/form/frontend/component";
import { Component as WidgetsToForms } from "@sps/crm/relations/widgets-to-forms/frontend/component";
import { Component as FormsToRequests } from "@sps/crm/relations/forms-to-requests/frontend/component";
import { Component as FormsToSteps } from "@sps/crm/relations/forms-to-steps/frontend/component";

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
            formsToSteps={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <FormsToSteps
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "formId",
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
            widgetsToForms={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <WidgetsToForms
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "formId",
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
            formsToRequests={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <FormsToRequests
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "formId",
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

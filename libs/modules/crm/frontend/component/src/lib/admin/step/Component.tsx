"use client";

import { Component as ParentComponent } from "@sps/crm/models/step/frontend/component";

import { Component as StepsToInputs } from "@sps/crm/relations/steps-to-inputs/frontend/component";

import { Component as FormsToSteps } from "@sps/crm/relations/forms-to-steps/frontend/component";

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
            formsToSteps={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <FormsToSteps
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "stepId",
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
            stepsToInputs={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <StepsToInputs
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "stepId",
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

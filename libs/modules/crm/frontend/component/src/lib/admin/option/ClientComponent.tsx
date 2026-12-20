"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/crm/models/option/frontend/component";

import { Component as InputsToOptions } from "@sps/crm/relations/inputs-to-options/frontend/component";

import { Component as OptionsToFileStorageModuleFiles } from "@sps/crm/relations/options-to-file-storage-module-files/frontend/component";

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
            optionsToFileStorageModuleFiles={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <OptionsToFileStorageModuleFiles
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "optionId",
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
            inputsToOptions={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <InputsToOptions
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "optionId",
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

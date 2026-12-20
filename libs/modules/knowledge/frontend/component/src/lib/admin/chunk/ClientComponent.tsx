"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/knowledge/models/chunk/frontend/component";

import { Component as SourcesToChunks } from "@sps/knowledge/relations/sources-to-chunks/frontend/component";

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
            sourcesToChunks={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <SourcesToChunks
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "chunkId",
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

"use client";

import { IComponentProps } from "./interface";
import { Component as Channel } from "@sps/broadcast/models/channel/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function App(props: IComponentProps) {
  return (
    <div
      data-module="broadcast"
      className={cn("w-full flex flex-col", props.className)}
    >
      <Channel
        language={props.language}
        isServer={false}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [
                {
                  column: "slug",
                  method: "eq",
                  value: "revalidation",
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity) => {
            return (
              <Channel
                language={props.language}
                key={entity.id}
                isServer={false}
                variant="subscription"
                dataSource="props"
                data={entity}
              />
            );
          });
        }}
      </Channel>
    </div>
  );
}

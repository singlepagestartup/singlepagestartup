"use client";

import { Component as ChannelsToMessages } from "@sps/broadcast/relations/channels-to-messages/frontend/component";
import type { variants } from "@sps/broadcast/relations/channels-to-messages/sdk/model";
import type { IClientComponentProps } from "./interface";

export function Component(props: IClientComponentProps) {
  return (
    <ChannelsToMessages
      language={props.language}
      isServer={false}
      variant="subscription"
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "channelId",
                method: "eq",
                value: props.channelId,
              },
            ],
          },
        },
      }}
    >
      {({ data }) =>
        data?.map((entity) => (
          <ChannelsToMessages
            key={entity.id}
            language={props.language}
            isServer={false}
            data={entity}
            variant={entity.variant as (typeof variants)[number]}
          />
        ))
      }
    </ChannelsToMessages>
  );
}

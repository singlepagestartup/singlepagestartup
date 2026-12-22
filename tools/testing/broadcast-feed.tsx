import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Component as Revalidation } from "../../apps/host/src/components/revalidation";
import { Component as ChannelsToMessages } from "@sps/broadcast/relations/channels-to-messages/frontend/component";
import { api as broadcastModuleChannelsToMessagesApi } from "@sps/broadcast/relations/channels-to-messages/sdk/client";
import type { IModel as IChannelsToMessages } from "@sps/broadcast/relations/channels-to-messages/sdk/model";

function Message({ id }: { id: string }) {
  const { data } = broadcastModuleChannelsToMessagesApi.message({ id });
  return data ? <li>{data.message.payload}</li> : null;
}

// A consumer of both subscription outputs. The built-in revalidation channel
// runs in the background, so it has no visible list to drive in the storefront.
function Feed({ channelId }: { channelId: string }) {
  const [links, setLinks] = useState<IChannelsToMessages[]>();
  return (
    <>
      <Revalidation language="en" isServer={false} />
      <output aria-label="Message count">{links?.length}</output>
      <ChannelsToMessages
        language="en"
        variant="subscription"
        isServer={false}
        set={setLinks}
        apiProps={{
          params: {
            filters: {
              and: [{ column: "channelId", method: "eq", value: channelId }],
            },
          },
        }}
      >
        {({ data }) => (
          <ol aria-label="Updates">
            {data?.map((link) => (
              <Message key={link.id} id={link.id} />
            ))}
          </ol>
        )}
      </ChannelsToMessages>
    </>
  );
}

createRoot(document.getElementById("app")!).render(
  <Feed channelId={location.pathname.slice(1)} />,
);

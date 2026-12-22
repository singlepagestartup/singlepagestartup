/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 *
 * BDD Suite: a project embeds the channel reader on a page.
 * Given: a public channel contains a message. The project may already have the channel.
 * When: a server renders the page or a browser opens the channel.
 * Then: the server supplies its initial list and the background browser reader
 * loads the linked message, even when it cannot read the channel a second time.
 */
import { cleanup, render, waitFor } from "@testing-library/react";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers";
import type { ReactNode } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { Component as Channel } from "@sps/broadcast/models/channel/frontend/component";
import { queryClient } from "@sps/broadcast/models/channel/sdk/client";
import {
  clientHost,
  route as channels,
  serverHost,
  type IModel as IChannel,
} from "@sps/broadcast/models/channel/sdk/model";
import { Component as ChannelsToMessages } from "@sps/broadcast/relations/channels-to-messages/frontend/component";
import { route as channelsToMessages } from "@sps/broadcast/relations/channels-to-messages/sdk/model";

// Jest loads both halves of the Next.js registry in the same process.
jest.mock("server-only", () => ({}));
Object.assign(globalThis, { setImmediate });

const channel = {
  id: "cb373df3-cf89-4906-8a2b-79a298c35d75",
  title: "Workshops",
  adminTitle: "Workshop schedule",
  slug: "workshops",
  variant: "default",
  createdAt: new Date(0),
  updatedAt: new Date(0),
} satisfies IChannel;
const message = {
  id: "2303c6b3-227d-4c8f-baf6-a04a281a705b",
  payload: "Workshop starts at nine",
  variant: "default",
};
const relation = {
  id: "0445a40a-0023-4fe9-8e7c-5f2d5632493b",
  channelId: channel.id,
  messageId: message.id,
  variant: "default",
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

function serve(host: string, preloaded = false) {
  const unexpected: string[] = [];
  let channelRead = false;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const { origin, pathname, searchParams } = new URL(String(input));
    const reply = (data: unknown) => new Response(JSON.stringify({ data }));
    if (
      origin === new URL(host).origin &&
      (options?.method ?? "GET") === "GET"
    ) {
      if (!preloaded && pathname === channels + "/" + channel.id) {
        channelRead = true;
        return reply(channel);
      }
      if (
        pathname === channelsToMessages &&
        searchParams.get("filters[and][0][column]") === "channelId" &&
        searchParams.get("filters[and][0][method]") === "eq" &&
        searchParams.get("filters[and][0][value]") === channel.id
      )
        return reply([relation]);
      if (pathname === channelsToMessages + "/" + relation.id + "/message")
        return reply({ relation, message });
    }
    unexpected.push(pathname);
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
    });
  });
  return () => {
    expect(unexpected).toEqual([]);
    if (!preloaded) expect(channelRead).toBe(true);
  };
}

it.each(["api", "props"] as const)(
  "reads the message for a channel supplied by %s",
  async (dataSource) => {
    const verifyRequests = serve(clientHost, dataSource === "props");
    const { container } = render(
      <Channel
        language="en"
        isServer={false}
        dataSource={dataSource}
        variant="subscription"
        data={channel}
      />,
    );
    // Channel is a background observer. Its published DOM record IDs distinguish
    // a delivered message from a channel shell or an empty relation.
    await waitFor(() => {
      expect(
        container
          .querySelector('[data-model="message"]')
          ?.getAttribute("data-id"),
      ).toBe(message.id);
    });
    verifyRequests();
  },
);

it("renders the channel and its linked message on the server without a client setter", async () => {
  const verifyRequests = serve(serverHost);
  const html = await renderServer(
    <>
      <Channel language="en" isServer variant="subscription" data={channel} />
      <ChannelsToMessages
        language="en"
        isServer
        variant="subscription"
        apiProps={{
          params: {
            filters: {
              and: [{ column: "channelId", method: "eq", value: channel.id }],
            },
          },
        }}
        set={() => {
          throw new Error("Cannot update the browser state on the server");
        }}
      >
        {({ data }) => data?.map((row) => <p key={row.id}>{row.messageId}</p>)}
      </ChannelsToMessages>
    </>,
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  expect(
    page.querySelector('[data-model="channel"]')?.getAttribute("data-id"),
  ).toBe(channel.id);
  expect(page.body.textContent).toBe(message.id);
  verifyRequests();
});

function renderServer(element: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    const chunks: Buffer[] = [];
    output.on("data", (chunk: Buffer) => chunks.push(chunk));
    output.on("end", () => resolve(Buffer.concat(chunks).toString()));
    output.on("error", reject);
    const stream = renderToPipeableStream(element, {
      onAllReady: () => stream.pipe(output),
      onError: reject,
    });
  });
}

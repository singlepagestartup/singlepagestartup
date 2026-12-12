import type { PropsWithChildren } from "react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { api } from "@sps/host/models/page/sdk/server";
import { Component as UrlSegmentValues } from "./index";

jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));
jest.mock("@sps/host/models/page/sdk/client", () => ({
  Provider: ({ children }: PropsWithChildren) => children,
  api: {},
}));
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { findByUrl: jest.fn() },
}));

it.each([
  {
    "social.profiles.id": "p",
    "social.chats.id": "c",
    "social.threads.id": "t",
  },
  {},
])(
  "renders the complete server-resolved map without choosing individual segments: %j",
  async (routeParams) => {
    jest
      .mocked(api.findByUrl)
      .mockResolvedValue({ id: "page", routeParams } as any);
    const stream = await renderToReadableStream(
      <UrlSegmentValues
        language="en"
        isServer
        variant="url-segment-values"
        url="/project"
      >
        {({ data }) => <output>{JSON.stringify(data)}</output>}
      </UrlSegmentValues>,
    );
    await stream.allReady;
    expect(await new Response(stream).text()).toContain(
      renderToStaticMarkup(<output>{JSON.stringify(routeParams)}</output>),
    );
    expect(api.findByUrl).toHaveBeenLastCalledWith({
      url: "/project",
      catchErrors: true,
      silentErrorStatuses: [404],
    });
  },
);

it("passes an unresolved Page as undefined rather than fabricating IDs", async () => {
  jest.mocked(api.findByUrl).mockResolvedValue(undefined);
  const stream = await renderToReadableStream(
    <UrlSegmentValues
      language="en"
      isServer
      variant="url-segment-values"
      url="/missing"
    >
      {({ data }) => <output>{data ? "resolved" : "missing"}</output>}
    </UrlSegmentValues>,
  );
  await stream.allReady;
  expect(await new Response(stream).text()).toContain(
    "<output>missing</output>",
  );
});

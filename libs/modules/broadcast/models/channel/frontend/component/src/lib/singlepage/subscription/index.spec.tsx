import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import type { PropsWithChildren } from "react";
import { Component } from "./index";
import type { IModel } from "./interface";

const mockProvider = jest.fn(({ children }: PropsWithChildren) => children);
const mockClientFindById = jest.fn();
const mockServerFindById = jest.fn();
const mockSubscription = jest.fn((_props: unknown) => <p>Message feed</p>);

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
}));
jest.mock("@sps/broadcast/models/channel/sdk/client", () => ({
  Provider: (props: PropsWithChildren) => mockProvider(props),
  api: { findById: (...args: unknown[]) => mockClientFindById(...args) },
}));
jest.mock("@sps/broadcast/models/channel/sdk/server", () => ({
  api: { findById: (...args: unknown[]) => mockServerFindById(...args) },
}));
jest.mock(
  "@sps/broadcast/relations/channels-to-messages/frontend/component",
  () => ({
    Component: (props: unknown) => mockSubscription(props),
  }),
);

const channel = {
  id: "channel-id",
  title: "Revalidation",
  adminTitle: "Revalidation",
  slug: "revalidation",
  variant: "default",
  createdAt: new Date(0),
  updatedAt: new Date(0),
} satisfies IModel;

const props = {
  language: "ru",
  variant: "subscription",
  data: channel,
} as const;

beforeEach(() => {
  jest.clearAllMocks();
  mockClientFindById.mockReturnValue({ data: channel, isLoading: false });
  mockServerFindById.mockResolvedValue(channel);
});

it.each([false, true])(
  "loads the channel once and mounts the client subscription (isServer=%s)",
  async (isServer) => {
    const stream = await renderToReadableStream(
      <Component {...props} isServer={isServer} />,
    );
    expect(await new Response(stream).text()).toContain("Message feed");
    expect(
      isServer ? mockServerFindById : mockClientFindById,
    ).toHaveBeenCalledTimes(1);
    expect(
      isServer ? mockServerFindById : mockClientFindById,
    ).toHaveBeenCalledWith({ id: channel.id });
    expect(
      isServer ? mockClientFindById : mockServerFindById,
    ).not.toHaveBeenCalled();
    expect(mockSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        apiProps: {
          params: {
            filters: {
              and: [{ column: "channelId", method: "eq", value: channel.id }],
            },
          },
        },
        language: "ru",
        isServer: false,
        variant: "subscription",
      }),
    );
  },
);

it("does not fetch a channel that the owning reader already loaded", () => {
  expect(
    renderToStaticMarkup(
      <Component {...props} isServer={false} dataSource="props" />,
    ),
  ).toContain("Message feed");
  expect(mockClientFindById).not.toHaveBeenCalled();
  expect(mockServerFindById).not.toHaveBeenCalled();
  expect(mockProvider).not.toHaveBeenCalled();
});

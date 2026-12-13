/** @jest-environment jsdom */
/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
import { render, screen } from "@testing-library/react";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers";
import { renderToPipeableStream } from "react-dom/server";
import type { PropsWithChildren, ReactNode } from "react";
import { Component } from "./index";
import type { IComponentProps } from "./interface";

Object.assign(globalThis, { setImmediate });

const mockClientFind = jest.fn();
const mockServerFind = jest.fn();

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
}));
jest.mock("@sps/broadcast/relations/channels-to-messages/sdk/client", () => ({
  Provider: ({ children }: PropsWithChildren) => children,
  api: { find: (...args: unknown[]) => mockClientFind(...args) },
}));
jest.mock("@sps/broadcast/relations/channels-to-messages/sdk/server", () => ({
  api: { find: (...args: unknown[]) => mockServerFind(...args) },
}));

const first = { id: "message-link-1" };
const second = { id: "message-link-2" };
const props: IComponentProps = {
  language: "ru",
  variant: "subscription",
  isServer: false,
  apiProps: {
    params: {
      filters: {
        and: [{ column: "channelId", method: "eq", value: "channel-id" }],
      },
    },
  },
  children: ({ data }) => data?.map((row) => <p key={row.id}>{row.id}</p>),
};

beforeEach(() => jest.clearAllMocks());

it("keeps the previous feed visible as the SDK refetches and forwards new results to the setter", () => {
  const set = jest.fn();
  mockClientFind.mockReturnValue({
    data: [first],
    isFetching: false,
    isLoading: false,
  });
  const view = render(<Component {...props} set={set} />);
  const mounted = screen.getByText(first.id);
  expect(mockClientFind).toHaveBeenCalledTimes(1);
  expect(mockClientFind).toHaveBeenCalledWith(props.apiProps);
  expect(set).toHaveBeenLastCalledWith([first]);

  mockClientFind.mockReturnValue({
    data: [first],
    isFetching: true,
    isLoading: false,
  });
  view.rerender(<Component {...props} set={set} />);
  expect(screen.getByText(first.id)).toBe(mounted);

  mockClientFind.mockReturnValue({
    data: [first, second],
    isFetching: false,
    isLoading: false,
  });
  view.rerender(<Component {...props} set={set} />);
  expect(screen.getByText(second.id)).toBeTruthy();
  expect(set).toHaveBeenLastCalledWith([first, second]);
});

it("uses the server SDK and the render callback without invoking the client setter", async () => {
  const set = jest.fn();
  mockServerFind.mockResolvedValue([first]);
  const html = await renderServer(<Component {...props} isServer set={set} />);
  expect(html).toContain(first.id);
  expect(mockServerFind).toHaveBeenCalledTimes(1);
  expect(mockServerFind).toHaveBeenCalledWith(props.apiProps);
  expect(mockClientFind).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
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

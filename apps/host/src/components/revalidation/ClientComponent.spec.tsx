/** @jest-environment jsdom */
import { act, render } from "@testing-library/react";
import { Component } from "./ClientComponent";
import type { Options } from "react-use-websocket";

let mockOnMessage: (event: MessageEvent) => void;
const mockReceive = jest.fn();
const mockState = {
  receive: mockReceive,
  setConnected: jest.fn(),
  subscribe: () => () => {},
  snapshot: () => [],
  check: jest.fn(),
  clear: jest.fn(),
};
jest.mock("@sps/shared-frontend-client-api", () => ({
  queryConsistency: () => mockState,
  queryClient: { invalidateQueries: jest.fn(), resetQueries: jest.fn() },
  consistencyPrincipal: jest.fn(() => ""),
}));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: jest.fn() }) },
}));
jest.mock("react-use-websocket", () => ({
  __esModule: true,
  ReadyState: { OPEN: 1 },
  default: (_url: string, options: Required<Pick<Options, "onMessage">>) => {
    mockOnMessage = options.onMessage;
    return {
      readyState: 1,
      sendJsonMessage: jest.fn(),
      getWebSocket: () => undefined,
    };
  },
}));

it("processes every replay frame even when React batches several messages before a render", () => {
  const view = render(<Component />);
  const frames = ["resync", "invalidate", "ready"].map((type) => ({
    protocol: 1,
    type,
    epoch: "same",
    cursor: "10",
    refs: ["ref"],
  }));
  act(() => {
    for (const frame of frames)
      mockOnMessage(
        new MessageEvent("message", { data: JSON.stringify(frame) }),
      );
  });
  expect(mockReceive.mock.calls.map(([message]) => message.type)).toEqual([
    "resync",
    "invalidate",
    "ready",
  ]);
  view.unmount();
});

it("distinguishes delayed updates on an open socket and retains that status until a healthy heartbeat", () => {
  const view = render(<Component />);
  const receive = (frame: object) =>
    act(() =>
      mockOnMessage(
        new MessageEvent("message", {
          data: JSON.stringify({
            protocol: 1,
            epoch: "test",
            cursor: "0",
            refs: [],
            ...frame,
          }),
        }),
      ),
    );
  receive({ type: "heartbeat", degraded: true });
  expect(
    view.getByText("Updates are delayed. Checking for changes."),
  ).toBeTruthy();
  receive({ type: "invalidate" });
  expect(
    view.getByText("Updates are delayed. Checking for changes."),
  ).toBeTruthy();
  receive({ type: "heartbeat", degraded: false });
  expect(
    view.queryByText("Updates are delayed. Checking for changes."),
  ).toBeNull();
  expect(view.getByText("Connected")).toBeTruthy();
  view.unmount();
});

jest.mock("sonner", () => ({ toast: jest.fn() }));
import { toast } from "sonner";
import { consistencyPrincipal } from "@sps/shared-frontend-client-api";

it("shows one private chat notice for the signed-in recipient and dismisses other accounts' frames", () => {
  const recipient = "27e9ee35-ea66-43c6-b2f1-c39ed7d5f701";
  (consistencyPrincipal as jest.Mock).mockReturnValue(recipient);
  const view = render(<Component language="ru" />);
  const notice = {
    slug: "chat-message",
    subjectId: recipient,
    messageId: "e67a0563-9bc5-4259-950d-bb7fc7d87aa8",
    chatId: "604d2737-100e-422e-839a-07bdbbc51f2c",
    threadId: "85ea5ede-815e-441a-a451-08c49347f136",
  };
  const emit = (frame: object) =>
    act(() =>
      mockOnMessage(
        new MessageEvent("message", { data: JSON.stringify(frame) }),
      ),
    );
  emit({ ...notice, subjectId: notice.chatId });
  emit(notice);
  emit(notice);
  expect(toast).toHaveBeenCalledTimes(1);
  expect(toast).toHaveBeenCalledWith(
    "Новое сообщение в чате",
    expect.objectContaining({
      id: notice.messageId,
      action: { label: "Открыть чат", onClick: expect.any(Function) },
    }),
  );
  view.unmount();
});

/** @jest-environment jsdom */
/**
 * BDD Suite: live updates in Host.
 * Given a visitor with an open page,
 * when delivery slows down, disconnects or resumes,
 * then the visitor sees the indicator only during an issue and briefly on
 * recovery, and still receives the right events.
 */
import { act, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component } from "./index";
import type { Options } from "react-use-websocket";

let mockOnMessage: (event: MessageEvent) => void;
let mockReadyState = 1;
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
  ReadyState: { CONNECTING: 0, OPEN: 1, CLOSED: 3 },
  default: (_url: string, options: Required<Pick<Options, "onMessage">>) => {
    mockOnMessage = options.onMessage;
    return {
      readyState: mockReadyState,
      sendJsonMessage: jest.fn(),
      getWebSocket: () => undefined,
    };
  },
}));

afterEach(() => {
  mockReadyState = 1;
  jest.useRealTimers();
});

it("processes every replay frame even when React batches several messages before a render", () => {
  const view = render(<Component language="en" isServer={false} />);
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

it("keeps the first connection and normal operation quiet, even past the outage timeout", () => {
  jest.useFakeTimers();
  mockReadyState = 0;
  const page = () => <Component language="ru" isServer={false} />;
  const view = render(page());
  expect(view.queryByRole("button")).toBeNull();
  act(() => jest.advanceTimersByTime(4999));
  expect(view.queryByRole("button")).toBeNull();
  mockReadyState = 1;
  view.rerender(page());
  expect(view.queryByRole("button")).toBeNull();
  act(() => jest.advanceTimersByTime(6000));
  expect(view.queryByRole("button")).toBeNull();
  view.unmount();
});

it("warns when the first connection stalls and hides the recovery after three seconds", () => {
  jest.useFakeTimers();
  mockReadyState = 0;
  const page = () => <Component language="ru" isServer={false} />;
  const view = render(page());
  act(() => jest.advanceTimersByTime(5000));
  expect(view.getByRole("status").textContent).toBe(
    "Обновления в реальном времени недоступны",
  );
  mockReadyState = 1;
  view.rerender(page());
  act(() => jest.advanceTimersByTime(2999));
  expect(view.getByRole("status").textContent).toBe(
    "Обновления в реальном времени активны",
  );
  act(() => jest.advanceTimersByTime(1));
  expect(view.queryByRole("button")).toBeNull();
  view.unmount();
});

it("distinguishes delayed updates on an open socket and retains that status until a healthy heartbeat", () => {
  jest.useFakeTimers();
  const view = render(<Component language="en" isServer={false} />);
  expect(view.queryByRole("button")).toBeNull();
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
  const status = view.getByRole("status");
  expect(status.textContent).toBe("Real-time updates are delayed");
  receive({ type: "invalidate" });
  expect(status.textContent).toBe("Real-time updates are delayed");
  receive({ type: "heartbeat", degraded: false });
  expect(status.textContent).toBe("Real-time updates are active");
  act(() => jest.advanceTimersByTime(3000));
  expect(view.queryByRole("button")).toBeNull();
  view.unmount();
});

it("reports an outage after five seconds across retries and clears it on recovery", () => {
  jest.useFakeTimers();
  const page = () => <Component language="ru" isServer={false} />;
  const view = render(page());
  mockReadyState = 3;
  view.rerender(page());
  const status = view.getByRole("status");
  act(() => jest.advanceTimersByTime(3000));
  mockReadyState = 0;
  view.rerender(page());
  act(() => jest.advanceTimersByTime(1999));
  expect(status.textContent).toBe("Восстанавливаем подключение");
  act(() => jest.advanceTimersByTime(1));
  expect(status.textContent).toBe("Обновления в реальном времени недоступны");
  mockReadyState = 1;
  view.rerender(page());
  expect(status.textContent).toBe("Обновления в реальном времени активны");
  act(() => jest.advanceTimersByTime(2000));
  mockReadyState = 3;
  view.rerender(page());
  act(() => jest.advanceTimersByTime(1000));
  expect(view.getByRole("status").textContent).toBe(
    "Восстанавливаем подключение",
  );
  mockReadyState = 1;
  view.rerender(page());
  act(() => jest.advanceTimersByTime(3000));
  expect(view.queryByRole("button")).toBeNull();
  view.unmount();
});

it("shows the localized tooltip on hover and keyboard focus and dismisses it with Escape", async () => {
  const user = userEvent.setup();
  mockReadyState = 3;
  const view = render(<Component language="ru" isServer={false} />);
  const indicator = view.getByRole("button", { name: "Состояние подключения" });
  expect(view.queryByRole("tooltip")).toBeNull();
  await user.hover(indicator);
  expect((await view.findByRole("tooltip")).textContent).toBe(
    "Восстанавливаем подключение",
  );
  await user.unhover(indicator);
  expect(view.queryByRole("tooltip")).toBeNull();
  await user.hover(indicator);
  await user.keyboard("{Escape}");
  expect(view.queryByRole("tooltip")).toBeNull();
  await user.tab();
  expect(view.getByRole("tooltip").textContent).toBe(
    "Восстанавливаем подключение",
  );
  view.unmount();
});

it("keeps the tooltip current on touch screens until the visitor taps again", async () => {
  const user = userEvent.setup();
  mockReadyState = 3;
  const page = () => <Component language="en" isServer={false} />;
  const view = render(page());
  const indicator = view.getByRole("button", { name: "Connection status" });
  const tap = () => user.pointer({ keys: "[TouchA]", target: indicator });
  await tap();
  expect(view.getByRole("tooltip").textContent).toBe(
    "Reconnecting to live updates",
  );
  mockReadyState = 1;
  view.rerender(page());
  expect(view.getByRole("tooltip").textContent).toBe(
    "Real-time updates are active",
  );
  await tap();
  expect(view.queryByRole("tooltip")).toBeNull();
  await tap();
  await user.pointer({ keys: "[TouchA]", target: document.body });
  expect(view.queryByRole("tooltip")).toBeNull();
  view.unmount();
});

jest.mock("sonner", () => ({ toast: jest.fn() }));
import { toast } from "sonner";
import { consistencyPrincipal } from "@sps/shared-frontend-client-api";

it("shows one private chat notice for the signed-in recipient and dismisses other accounts' frames", () => {
  const recipient = "27e9ee35-ea66-43c6-b2f1-c39ed7d5f701";
  (consistencyPrincipal as jest.Mock).mockReturnValue(recipient);
  const view = render(<Component language="ru" isServer={false} />);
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

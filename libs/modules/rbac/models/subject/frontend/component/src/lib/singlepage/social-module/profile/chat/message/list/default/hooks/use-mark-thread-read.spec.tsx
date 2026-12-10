/** @jest-environment jsdom */

import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { useMarkThreadRead } from "./use-mark-thread-read";

const mockMutateAsync = jest.fn(async () => ({}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    socialModuleChatFindByIdThreadMarkRead: () => ({
      mutateAsync: mockMutateAsync,
    }),
  },
}));
const unread = new Set(["earlier", "later", "replacement"]);

function Timeline({
  profileId,
  row = "earlier",
}: {
  profileId: string;
  row?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  useMarkThreadRead({
    subjectId: "subject",
    socialModuleProfileId: profileId,
    socialModuleChatId: "chat",
    socialModuleThreadId: "thread",
    unreadMessageIds: unread,
    viewportRef,
  });
  return (
    <div ref={viewportRef}>
      <div data-chat-message-id={row}>{row}</div>
      <div data-chat-message-id="later">later</div>
    </div>
  );
}

it("records only intersecting rows of the focused tab and active profile, including recycled nodes", async () => {
  const original = globalThis.IntersectionObserver;
  let visibility: DocumentVisibilityState = "hidden";
  let focused = true;
  jest
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => visibility);
  jest.spyOn(document, "hasFocus").mockImplementation(() => focused);
  const observe = jest.fn();
  let deliver: (target: HTMLElement, height?: number) => void = () => {};
  globalThis.IntersectionObserver = jest.fn().mockImplementation((callback) => {
    deliver = (target, height = 50) =>
      callback([
        {
          target,
          isIntersecting: height > 0,
          intersectionRect: { height, width: 30 },
        },
      ]);
    return { observe, unobserve: jest.fn(), disconnect: jest.fn() };
  });

  try {
    const view = render(<Timeline profileId="one" />);
    expect(observe).not.toHaveBeenCalled();
    visibility = "visible";
    focused = false;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(observe).not.toHaveBeenCalled();
    focused = true;
    act(() => window.dispatchEvent(new Event("focus")));
    const earlier = view.getByText("earlier");
    const later = view.getByText("later");
    expect(observe).toHaveBeenCalledWith(earlier);
    expect(observe).toHaveBeenCalledWith(later);
    act(() => {
      deliver(earlier, 0);
      deliver(later);
      deliver(later);
    });
    expect(mockMutateAsync.mock.calls).toEqual([
      [
        expect.objectContaining({
          data: { profileId: "one", messageId: "later" },
        }),
      ],
    ]);
    const oldDelivery = deliver;
    view.rerender(<Timeline profileId="two" />);
    act(() => {
      oldDelivery(earlier);
      deliver(later);
    });
    expect(mockMutateAsync).toHaveBeenCalledTimes(2);
    expect(mockMutateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { profileId: "two", messageId: "later" },
      }),
    );
    await act(async () => {
      view.rerender(<Timeline profileId="two" row="replacement" />);
    });
    act(() => deliver(view.getByText("replacement")));
    expect(mockMutateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { profileId: "two", messageId: "replacement" },
      }),
    );
    visibility = "hidden";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => deliver(later));
    expect(mockMutateAsync).toHaveBeenCalledTimes(3);
    view.unmount();
  } finally {
    globalThis.IntersectionObserver = original;
    jest.restoreAllMocks();
  }
});

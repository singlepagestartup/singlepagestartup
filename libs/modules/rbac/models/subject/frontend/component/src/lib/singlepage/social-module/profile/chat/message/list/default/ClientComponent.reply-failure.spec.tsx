/** @jest-environment jsdom */
import { useSyncExternalStore } from "react";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import {
  mockChatComponentState,
  mockMessageCreateMutate,
  renderComponent,
  resetChatComponentMocks,
} from "./test-utils";

const { api } = jest.requireMock("@sps/rbac/models/subject/sdk/client");
const readActions =
  api.socialModuleProfileFindByIdChatFindByIdActionFind as jest.Mock;
const original = readActions.getMockImplementation();
const startedAt = "2026-07-13T12:00:00.000Z";

function action(
  eventId: string,
  reason: "wallet-balance" | "attachment" | "prepare",
  status = "failed",
) {
  return {
    id: "action-" + eventId,
    variant: "ai-execution",
    createdAt: startedAt,
    updatedAt: startedAt,
    payload: {
      version: 1,
      runId: "reply:" + eventId,
      replySocialProfileId: "agent",
      phase: "reply_generation",
      status,
      startedAt,
      steps: [],
      ...(reason === "wallet-balance" && { replyFailure: reason }),
      ...(reason === "attachment" && {
        rejectedFileName: "old.wav",
        selectedModelId: "old-model",
      }),
    },
  };
}

function notice(
  eventId: string,
  reason: "wallet-balance" | "attachment" | "prepare",
) {
  return {
    id: "notice-" + eventId,
    variant: "customer-work",
    description: "Persisted response for " + reason,
    workReplyKey: customerWorkReplyFailureNoticeKey(eventId),
    metadata: { customerWorkReplyFailure: reason },
    authorProfileIds: ["agent"],
    createdAt: startedAt,
  };
}

beforeEach(resetChatComponentMocks);
afterEach(() => readActions.mockImplementation(original!));

it.each(["wallet-balance", "attachment", "prepare"] as const)(
  "renders the saved %s reply without duplicating a cached failure or resetting the draft",
  async (reason) => {
    let actions = [action("one", reason)];
    const listeners = new Set<() => void>();
    readActions.mockImplementation(() => ({
      data: useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        () => actions,
      ),
    }));
    renderComponent("customer-work");
    expect(screen.queryByRole("alert")).toBeNull();
    const draft = screen.getByRole("textbox", {
      name: "Message",
    }) as HTMLTextAreaElement;
    draft.focus();
    fireEvent.change(draft, { target: { value: "Please try again" } });
    draft.setSelectionRange(2, 5);
    const saved = notice("one", reason);
    act(() => {
      mockChatComponentState.socialModuleMessages = [saved];
      actions = [...actions];
      listeners.forEach((listener) => listener());
    });
    const log = screen.getByRole("log", { name: "Messages" });
    expect(
      within(log).getByText(saved.description).closest("article"),
    ).toBeTruthy();
    expect(within(log).queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(draft);
    expect([draft.value, draft.selectionStart, draft.selectionEnd]).toEqual([
      "Please try again",
      2,
      5,
    ]);
    act(() => {
      actions = [
        action("other", "attachment"),
        action("one", reason, "running"),
      ];
      listeners.forEach((listener) => listener());
    });
    expect(within(log).queryByRole("status")).toBeNull();
    expect(within(log).queryByRole("alert")).toBeNull();
    expect(within(log).queryByText(/old.wav/)).toBeNull();
    expect(within(log).getAllByText(saved.description)).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Send message"));
    await waitFor(() =>
      expect(mockMessageCreateMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ description: "Please try again" }),
        }),
        expect.any(Object),
      ),
    );
  },
);

it("hides the paused reply while actions refresh and shows replies that start after the pause", () => {
  const runningReply = {
    ...action("one", "prepare", "running"),
    actorProfiles: [{ id: "agent", title: { ru: "Аккаунт-менеджер" } }],
  };
  const unrelatedReply = {
    ...action("two", "prepare", "running"),
    actorProfiles: [{ id: "another-agent", title: { ru: "Другой сотрудник" } }],
  };
  let actions = [runningReply, unrelatedReply];
  const listeners = new Set<() => void>();
  readActions.mockImplementation(() => ({
    data: useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      () => actions,
    ),
  }));
  renderComponent("customer-work", { language: "ru" });
  const log = within(screen.getByRole("log"));
  expect(log.getByText("Аккаунт-менеджер печатает")).toBeTruthy();
  expect(log.getByText("Другой сотрудник печатает")).toBeTruthy();

  const paused = {
    ...notice("one", "prepare"),
    description:
      "Работа приостановлена. Для продолжения магазину нужно пополнить свой счёт в USD.",
    workReplyKey: "work-funding-delay:one",
    metadata: {},
    createdAt: "2026-07-13T12:01:00.000Z",
  };
  act(() => {
    mockChatComponentState.socialModuleMessages = [paused];
    actions = [...actions];
    listeners.forEach((listener) => listener());
  });
  expect(log.getByText(paused.description)).toBeTruthy();
  expect(log.queryByText("Аккаунт-менеджер печатает")).toBeNull();
  expect(log.getByText("Другой сотрудник печатает")).toBeTruthy();

  const resumedAt = "2026-07-13T12:02:00.000Z";
  act(() => {
    actions = [
      {
        ...runningReply,
        updatedAt: resumedAt,
        payload: { ...runningReply.payload, startedAt: resumedAt },
      },
      unrelatedReply,
    ];
    listeners.forEach((listener) => listener());
  });
  expect(log.getByText("Аккаунт-менеджер печатает")).toBeTruthy();
});

it("shows a saved reply while chat actions are still loading", () => {
  readActions.mockImplementation(() => ({ data: undefined, isLoading: true }));
  const saved = notice("one", "wallet-balance");
  renderComponent("customer-work", {
    socialModuleMessagesAndActionsQuery: [{ type: "message", data: saved }],
  });
  expect(
    within(screen.getByRole("log")).getByText(saved.description),
  ).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps tool execution visible beside a saved reply", () => {
  const saved = notice("one", "prepare");
  const tool = action("one", "prepare");
  const toolAction = {
    ...tool,
    payload: {
      ...tool.payload,
      phase: "tool_completed",
      triggerMessageId: "request",
    },
  };
  renderComponent("customer-work", {
    socialModuleMessagesAndActionsQuery: [
      { type: "message", data: saved },
      { type: "action", data: toolAction },
    ],
  });
  const log = screen.getByRole("log");
  expect(within(log).getByText(saved.description)).toBeTruthy();
  expect(within(log).getByText("A tool call failed")).toBeTruthy();
});

it("clears cached messages if the thread's action reader reports revoked access", () => {
  readActions.mockImplementation(() => ({
    data: [],
    error: { status: 403 },
    isLoading: false,
  }));
  const saved = notice("one", "wallet-balance");
  renderComponent("customer-work", {
    socialModuleMessagesAndActionsQuery: [{ type: "message", data: saved }],
  });
  expect(screen.queryByText(saved.description)).toBeNull();
});

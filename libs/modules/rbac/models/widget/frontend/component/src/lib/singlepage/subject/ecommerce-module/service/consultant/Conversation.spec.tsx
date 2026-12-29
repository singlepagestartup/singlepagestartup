/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { Component } from "./ClientComponent";
import type { IComponentProps as ISubjectProps } from "@sps/rbac/models/subject/frontend/component";
import type { IConsultantThreadProps } from "./interface";

const mockMutate = jest.fn();
const attachment = new File(["brief"], "brief.txt", { type: "text/plain" });

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    storefrontDialog: () => ({ mutateAsync: mockMutate }),
    storefrontDialogOrder: () => ({ mutateAsync: mockMutate }),
  },
}));

jest.mock("./Thread", () => ({
  ConsultantThread: (props: IConsultantThreadProps) => (
    <>
      <p>{props.threadId}</p>
      <button
        type="button"
        onClick={() => void props.dialog.onButtonSelect("prompt", "sf:support")}
      >
        Support
      </button>
      <button
        type="button"
        onClick={() => void props.dialog.onSendMessage("Brief", [attachment])}
      >
        Send brief
      </button>
    </>
  ),
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (
    props: Extract<ISubjectProps, { variant: "authentication-me-default" }>,
  ) =>
    props.children?.({ data: { id: "guest" } as never, authenticated: false }),
}));

beforeEach(() => mockMutate.mockReset());

it("starts once for a guest and selects the returned support discussion in place", async () => {
  const consultations: { chatId: string; threadId: string }[] = [];
  const sentMessages: { threadId: string; text: string; files: File[] }[] = [];
  const supportConversation = {
    chatId: "order-chat",
    threadId: "support",
    threadVariant: "support",
  };

  mockMutate.mockImplementation(async ({ id, data, files }) => {
    const { turn } = data;
    if (
      id !== "guest" ||
      "operation" in data ||
      turn.language !== "en" ||
      typeof turn.operationKey !== "string"
    ) {
      throw new Error("Invalid guest dialog request");
    }

    if (turn.kind === "start") {
      const conversation = {
        chatId: "chat",
        threadId: `consultation-${consultations.length + 1}`,
      };
      consultations.push(conversation);
      return { conversation };
    }

    if (
      turn.kind === "button" &&
      turn.threadId === consultations[0]?.threadId &&
      turn.messageId === "prompt" &&
      turn.value === "sf:support"
    ) {
      return { conversation: supportConversation };
    }

    if (turn.kind === "text") {
      sentMessages.push({ threadId: turn.threadId, text: turn.text, files });
      return { conversation: supportConversation };
    }

    throw new Error("Unexpected dialog turn");
  });

  render(
    <StrictMode>
      <Component language="en" />
    </StrictMode>,
  );
  await screen.findByText("consultation-1");
  expect(consultations).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: "Support" }));
  await screen.findByText("support");
  expect(screen.queryByText("consultation-1")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Send brief" }));
  await waitFor(() =>
    expect(sentMessages).toEqual([
      { threadId: "support", text: "Brief", files: [attachment] },
    ]),
  );
  expect(consultations).toHaveLength(1);
});

it("retries a failed start with the same operation key", async () => {
  const conversations = new Map<string, { chatId: string; threadId: string }>();
  mockMutate.mockImplementation(async ({ data }) => {
    const { turn } = data;
    if (turn.kind !== "start" || !turn.operationKey) {
      throw new Error("Invalid start request");
    }

    const existing = conversations.get(turn.operationKey);
    if (existing) {
      return { conversation: existing };
    }

    conversations.set(turn.operationKey, {
      chatId: "chat",
      threadId: `consultation-${conversations.size + 1}`,
    });
    throw new Error("Offline");
  });
  render(<Component language="en" />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByText("consultation-1");
  expect(conversations.size).toBe(1);
});

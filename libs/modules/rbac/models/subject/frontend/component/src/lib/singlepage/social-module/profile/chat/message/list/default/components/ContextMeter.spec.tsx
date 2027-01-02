/** @jest-environment jsdom */
/**
 * Given successive replies with independent usage in a thread,
 * when a participant opens the meter or moves to another thread,
 * then only the latest generation is shown, without carrying counts across threads.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { ContextMeter } from "./ContextMeter";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";

const mockMessages: Partial<IChatMessage>[] = [];
jest.mock("../hooks/use-thread-messages", () => ({
  useThreadMessages: (
    _scope: unknown,
    _poll: false,
    query: { select: (messages: unknown[]) => unknown },
  ) => ({ data: query.select(mockMessages) }),
}));
const scope = {
  language: "ru",
  subjectId: "subject",
  socialModuleProfileId: "profile",
  socialModuleChatId: "chat",
  socialModuleThreadId: "thread",
};
const agentContext = {
  model: "gpt-6.2-astra",
  window: 1000000,
  inputLimit: 922000,
  compacted: true,
  inputTokens: 10712,
  outputTokens: 103,
};

it("shows provider input and output once, marks compacted replies and clears the meter in a new conversation", async () => {
  mockMessages.push(
    { agentContext: { ...agentContext, inputTokens: 860200 } },
    { agentContext },
    {},
  );
  const { rerender } = render(<ContextMeter {...scope} />);
  const meter = screen.getByRole("meter", { name: "Контекст" });
  expect(meter.getAttribute("aria-valuenow")).toBe("10815");
  expect(meter.getAttribute("aria-valuemax")).toBe("1000000");
  fireEvent.click(screen.getByRole("button", { name: /Контекст 1,1/ }));
  expect(
    (await screen.findByText(/Агент использовал резюме/)).textContent,
  ).toContain("остались в чате");
  expect(
    screen.getByText(/Лимит входа/).textContent?.replace(/\s/g, ""),
  ).toContain("783700");
  mockMessages.length = 0;
  rerender(<ContextMeter {...scope} socialModuleThreadId="new" />);
  expect(screen.queryByRole("meter")).toBeNull();
  expect(screen.getByRole("button", { name: "Контекст —" })).toBeTruthy();
});

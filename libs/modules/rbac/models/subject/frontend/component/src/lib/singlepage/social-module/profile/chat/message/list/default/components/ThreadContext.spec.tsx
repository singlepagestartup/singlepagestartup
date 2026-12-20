/** @jest-environment jsdom */

/**
 * BDD Suite: Files in a chat thread.
 *
 * Given: Messages can share an attachment or include private files.
 * When: A participant opens the thread sidebar.
 * Then: The sidebar shows up to three distinct files in message order.
 * More opens the gallery only when there are additional files.
 */

import {
  fireEvent,
  render,
  renderHook,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import { ThreadContext } from "./ThreadContext";
import { ThreadFilesContent, useThreadHasFiles } from "./ThreadFiles";

const mockThreadMessages = jest.fn();
const mockDownload = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  privateMediaPath: jest.requireActual(
    "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/private-media",
  ).privateMediaPath,
  api: {
    privateMediaDownload: (...args: unknown[]) => mockDownload(...args),
  },
}));

jest.mock("../hooks/use-thread-messages", () => ({
  useThreadAttachmentIndex: (
    scope: unknown,
    enabled: boolean,
    select?: unknown,
  ) =>
    mockThreadMessages(scope, false, {
      enabled,
      select,
      attachmentIndex: true,
    }),
  useThreadMessages: (...args: unknown[]) => mockThreadMessages(...args),
}));
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: ({ data, layout }: { data: { id: string }; layout: string }) => (
    <p data-layout={layout}>{data.id}</p>
  ),
}));
jest.mock("./ThreadCustomerWork", () => ({
  ThreadCustomerWork: () => <p>Customer work controls</p>,
}));

const scope = {
  subjectId: "buyer",
  socialModuleProfileId: "profile",
  socialModuleChatId: "chat",
  socialModuleThreadId: "thread",
  language: "en",
  resultSectionRef: null,
  onVersionSelect: jest.fn(),
};

it("shows exactly three distinct files across protected and public messages without More", () => {
  mockThreadMessages.mockReturnValue({
    data: [
      {
        id: "private",
        variant: "customer-work",
        privateAttachments: [{ id: "one", name: "First.txt" }],
      },
      { id: "public", attachments: [{ id: "Second" }] },
      { id: "repeat", attachments: [{ id: "Second" }, { id: "Third" }] },
    ],
  });
  render(<ThreadContext {...scope} isCustomerWork={false} />);
  expect(
    screen.getAllByRole("listitem").map((item) => item.textContent),
  ).toEqual([expect.stringContaining("First.txt"), "Second", "Third"]);
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
});

it("opens a four-file gallery, previews an older private upload, and restores focus through both dialogs", async () => {
  const records = [
    { id: "public", attachments: [{ id: "One" }, { id: "Two" }] },
    {
      id: "protected",
      variant: "customer-work",
      attachments: [{ id: "Unrelated public record" }],
      privateAttachments: [
        { id: "three", name: "Three.bin" },
        { id: "four", name: "Four.txt" },
      ],
    },
  ];
  mockThreadMessages.mockReturnValue({ data: records });
  mockDownload.mockResolvedValue(
    new Blob(["Four contents"], { type: "application/octet-stream" }),
  );
  render(<ThreadContext {...scope} isCustomerWork={false} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByText("Four.txt")).toBeNull();
  const more = screen.getByRole("button", { name: "More" });
  fireEvent.click(more);
  const gallery = screen.getByRole("dialog", { name: "All files" });
  expect(within(gallery).getAllByRole("listitem")).toHaveLength(4);
  expect(within(gallery).getByRole("list").className).toMatch(
    /grid-cols-2.*lg:grid-cols-6/,
  );
  expect(within(gallery).getByText("One").getAttribute("data-layout")).toBe(
    "gallery",
  );
  expect(within(gallery).queryByText("Unrelated public record")).toBeNull();
  const tile = within(gallery).getByRole("button", {
    name: "Preview Four.txt",
  });
  tile.focus();
  fireEvent.click(tile);
  const preview = screen.getByRole("dialog", { name: "Four.txt" });
  expect(await within(preview).findByText("Four contents")).toBeTruthy();
  expect(mockDownload).toHaveBeenCalledWith(
    expect.objectContaining({
      target: ["work", "buyer", "thread", "protected", "four"],
      signal: expect.any(AbortSignal),
      maxBytes: expect.any(Number),
    }),
  );
  expect(within(preview).queryByRole("link")).toBeNull();
  fireEvent.keyDown(preview, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(tile));
  expect(screen.getByRole("dialog", { name: "All files" })).toBe(gallery);
  fireEvent.keyDown(gallery, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(more));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("uses the CRM attachment operation for a gallery file in the original task message", async () => {
  const download = async (messageId: string, attachmentId: string) => {
    if (messageId !== "task-message" || attachmentId !== "d") {
      throw new Error("Attachment unavailable");
    }
    return new Blob(["Staff text"], { type: "application/octet-stream" });
  };
  const messages = [
    {
      id: "recent-message",
      variant: "customer-work",
      privateAttachments: ["a", "b", "c"].map((id) => ({
        id,
        name: id + ".txt",
      })),
    },
    {
      id: "task-message",
      variant: "customer-work",
      privateAttachments: [{ id: "d", name: "d.txt" }],
    },
  ];
  render(
    <ThreadFilesContent
      {...scope}
      language="ru"
      isCustomerWork
      messages={messages as IChatMessage[]}
      onAttachmentDownload={download}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Ещё" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Все файлы" })).getByRole(
      "button",
      { name: "Открыть d.txt" },
    ),
  );
  const preview = screen.getByRole("dialog", { name: "d.txt" });
  expect(await within(preview).findByText("Staff text")).toBeTruthy();
});

it("omits the Files heading when the selected discussion has no attachments", () => {
  mockThreadMessages.mockReturnValue({ data: [{ id: "message" }] });
  render(<ThreadContext {...scope} isCustomerWork={false} />);
  expect(screen.queryByRole("heading", { name: "Files" })).toBeNull();
});

it("opens file context only for attachments visible in that discussion", () => {
  const workMessage = {
    id: "work-message",
    variant: "customer-work",
    attachments: [{ id: "file" }],
  };
  const regularMessage = { variant: "default", attachments: [{ id: "file" }] };
  const privateMessage = {
    ...workMessage,
    privateAttachments: [{ id: "private-file", name: "Brief.pdf" }],
  };
  mockThreadMessages.mockReturnValue({ data: [workMessage] });
  const { rerender } = render(
    <ThreadContext {...scope} isCustomerWork={false} />,
  );

  expect(screen.queryByText("file")).toBeNull();
  mockThreadMessages.mockReturnValue({ data: [regularMessage] });
  rerender(
    <ThreadContext {...scope} socialModuleThreadId="regular-thread" isCustomerWork={false} />,
  );
  expect(screen.getByText("file")).toBeTruthy();
  rerender(<ThreadContext {...scope} isCustomerWork />);
  expect(screen.queryByText("file")).toBeNull();
  mockThreadMessages.mockReturnValue({ data: [privateMessage] });
  rerender(
    <ThreadContext {...scope} socialModuleThreadId="work-thread" isCustomerWork />,
  );
  expect(screen.getByRole("button", { name: "Preview Brief.pdf" })).toBeTruthy();
  mockThreadMessages.mockReturnValue({
    data: [privateMessage],
    error: { status: 403 },
  });
  rerender(
    <ThreadContext {...scope} socialModuleThreadId="foreign-thread" isCustomerWork />,
  );
  expect(screen.queryByRole("heading", { name: "Files" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Preview Brief.pdf" })).toBeNull();
});

it("keeps work attachments on the signed-in buyer's download path", async () => {
  mockThreadMessages.mockReturnValue({
    data: [
      {
        id: "work-message",
        variant: "customer-work",
        attachments: [{ id: "Public file record" }],
        privateAttachments: [{ id: "private-file", name: "Private brief.txt" }],
      },
    ],
  });
  mockDownload.mockResolvedValueOnce(
    new Blob(["Private buyer brief"], { type: "text/plain" }),
  );
  const work = {
    chatId: scope.socialModuleChatId,
    threadId: scope.socialModuleThreadId,
  } as ICustomerWorkView;
  const { container } = render(
    <ThreadContext {...scope} isCustomerWork work={work} />,
  );

  expect(screen.getByText("Customer work controls")).toBeTruthy();
  expect(screen.queryByText("Public file record")).toBeNull();
  expect(container.querySelector("a, iframe, object, embed, img")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Preview Private brief.txt" }),
  );
  const preview = screen.getByRole("dialog", { name: "Private brief.txt" });
  expect(await within(preview).findByText("Private buyer brief")).toBeTruthy();
  expect(mockDownload).toHaveBeenLastCalledWith(
    expect.objectContaining({
      target: ["work", "buyer", "thread", "work-message", "private-file"],
    }),
  );
  expect(within(preview).queryByRole("link")).toBeNull();
});

it("finds files beyond the first 100 messages and loads the older public File only from its original message", async () => {
  const firstPage = Array.from({ length: 100 }, (_, i) => ({ id: String(i) }));
  const directory = [
    {
      id: "employee-message",
      variant: "customer-work",
      privateAttachments: [
        { id: "p1", name: "One.txt" },
        { id: "p2", name: "Two.txt" },
        { id: "p3", name: "Three.txt" },
      ],
    },
    {
      id: "older-message",
      publicAttachmentRefs: [
        { id: "Original public image", name: "Original.png" },
      ],
    },
  ];
  mockThreadMessages.mockImplementation((requestedScope, _interval, options = {}) => {
    if (options.enabled === false) return {};
    if (
      requestedScope.subjectId !== scope.subjectId ||
      requestedScope.socialModuleProfileId !== scope.socialModuleProfileId ||
      requestedScope.socialModuleChatId !== scope.socialModuleChatId ||
      requestedScope.socialModuleThreadId !== scope.socialModuleThreadId
    ) {
      return { data: [], error: { status: 403 } };
    }
    let data: unknown[] = firstPage;
    if (options.attachmentIndex) data = directory;
    if (options.attachmentMessageId) {
      if (options.attachmentMessageId !== "older-message") return { data: undefined };
      data = [
        {
          id: "older-message",
          attachments: [{ id: "Original public image", file: "/original.png" }],
        },
      ];
    }
    return { data: options.select ? options.select(data) : data };
  });
  const { result } = renderHook(() => useThreadHasFiles(scope, false));
  expect(result.current).toBe(true);
  render(<ThreadContext {...scope} isCustomerWork={false} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(
    mockThreadMessages.mock.calls.some((call) => call[2]?.attachmentMessageId),
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  const gallery = within(screen.getByRole("dialog", { name: "All files" }));
  expect(await gallery.findByText("Original public image")).toBeTruthy();
});

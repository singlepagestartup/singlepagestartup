/** @jest-environment jsdom */
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  api: { previewText: jest.fn(), download: jest.fn() },
}));
import { fireEvent, render, screen, within } from "@testing-library/react";
const mockFiles = [
  {
    id: "file-1",
    file: "/first.png",
    adminTitle: "First.png",
    mimeType: "image/png",
  },
  {
    id: "file-2",
    file: "/second.svg",
    adminTitle: "Second.svg",
    mimeType: "image/svg+xml",
  },
  {
    id: "file-3",
    file: "/third.pdf",
    adminTitle: "Third.pdf",
    mimeType: "application/pdf",
  },
];
jest.mock(
  "@sps/social/relations/profiles-to-messages/frontend/component",
  () => ({
    Component: jest.fn((props: any) =>
      props.children({
        data: [
          {
            profileId:
              props.apiProps.params.filters.and[0].value === "user-message"
                ? "requester"
                : "author-assistant",
          },
        ],
      }),
    ),
  }),
);
jest.mock(
  "@sps/social/relations/messages-to-file-storage-module-files/frontend/component",
  () => ({
    Component: jest.fn((props: any) =>
      props.children({
        data:
          props.apiProps.params.filters.and[0].value === "user-message"
            ? [
                {
                  id: "link-3",
                  variant: "default",
                  fileStorageModuleFileId: "file-3",
                  orderIndex: 2,
                },
                {
                  id: "link-1",
                  variant: "default",
                  fileStorageModuleFileId: "file-1",
                  orderIndex: 0,
                },
                {
                  id: "link-2",
                  variant: "default",
                  fileStorageModuleFileId: "file-2",
                  orderIndex: 1,
                },
              ]
            : [],
      }),
    ),
  }),
);
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: (props: any) =>
    props.variant === "find"
      ? props.children({
          data: mockFiles.filter(
            (file) => file.id === props.apiProps.params.filters.and[0].value,
          ),
        })
      : jest
          .requireActual(
            "@sps/file-storage/models/file/frontend/component/src/lib/singlepage/attachment-ai-chat/Component",
          )
          .Component(props),
}));
import { Component } from "./Component";
it("keeps Russian message controls and file previews in the selected locale", () => {
  render(
    <Component
      {...({
        language: "ru",
        data: [
          {
            id: "user-message",
            description: "Мои материалы",
            createdAt: "2026-10-13T00:00:00Z",
          },
          {
            id: "assistant-message",
            description: "Ответ помощника",
            createdAt: "2026-10-13T00:00:01Z",
          },
        ],
        requesterProfileId: "requester",
        onProfileOpen: jest.fn(),
      } as any)}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Открыть профиль помощника" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "О помощнике" })).toBeTruthy();
  const files = screen.getByRole("list", { name: "Файлы сообщения" });
  expect(
    within(files).getByRole("button", { name: "Открыть First.png" }),
  ).toBeTruthy();
  const ownMessage = screen.getByText("Мои материалы").closest("article");
  expect(ownMessage?.classList.contains("ml-auto")).toBe(true);
  expect(within(ownMessage!).queryByText(/^(You|Вы)$/)).toBeNull();
});

it("opens the actual assistant author from both the avatar and name; user messages remain noninteractive", () => {
  const open = jest.fn();
  render(
    <Component
      {...({
        language: "en",
        data: [
          {
            id: "user-message",
            description: "Question",
            createdAt: "2026-10-12T00:00:00Z",
          },
          {
            id: "assistant-message",
            description: "Answer",
            createdAt: "2026-10-12T00:00:01Z",
          },
        ],
        requesterProfileId: "requester",
        assistantProfileId: "fallback-assistant",
        onProfileOpen: open,
      } as any)}
    />,
  );
  expect(
    screen.getAllByRole("button", { name: "Open assistant profile" }),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Open assistant profile" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "About this assistant" }));
  expect(open.mock.calls).toEqual([["author-assistant"], ["author-assistant"]]);
});
it("opens the project assistant for an empty document introduction", () => {
  const open = jest.fn();
  render(
    <Component
      {...({
        language: "en",
        data: [],
        assistantProfileId: "project",
        onProfileOpen: open,
      } as any)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "About this assistant" }));
  expect(open).toHaveBeenCalledWith("project");
});

it("preserves attachment order and offers legacy SVG for download", async () => {
  const { download } = jest.requireMock(
    "@sps/file-storage/models/file/sdk/client",
  ).api;
  download.mockClear();
  render(
    <Component
      {...({
        language: "en",
        data: [
          {
            id: "user-message",
            description: "References",
            createdAt: "2026-10-13T00:00:00Z",
          },
        ],
        requesterProfileId: "requester",
      } as any)}
    />,
  );
  const gallery = screen.getByRole("list", { name: "Message attachments" });
  expect(
    gallery
      .closest(
        '[data-module="social"][data-model="message"][data-variant="list-ai-chat"]',
      )
      ?.getAttribute("data-id"),
  ).toBe("user-message");
  expect(
    Array.from(
      gallery.querySelectorAll(
        '[data-relation="messages-to-file-storage-module-files"]',
      ),
      (node) => node.getAttribute("data-id"),
    ),
  ).toEqual(["link-1", "link-2", "link-3"]);
  expect(
    within(gallery)
      .getAllByRole("button", { name: /^(Preview|Download) / })
      .map((link) => link.getAttribute("aria-label")),
  ).toEqual(["Preview First.png", "Download Second.svg", "Preview Third.pdf"]);
  expect(within(gallery).getByText("Second.svg")).toBeTruthy();
  expect(within(gallery).getByText("SVG")).toBeTruthy();
  expect(gallery.querySelector('img[src$=".svg"],a[href$=".svg"]')).toBeNull();
  expect(download).not.toHaveBeenCalledWith(
    expect.objectContaining({
      src: expect.stringMatching(/\/public\/second\.svg$/),
    }),
  );

  download.mockRejectedValueOnce(new Error("Download unavailable"));
  fireEvent.click(
    within(gallery).getByRole("button", { name: "Download Second.svg" }),
  );
  expect((await within(gallery).findByRole("alert")).textContent).toBe(
    "The file could not be downloaded.",
  );
  expect(download).toHaveBeenCalledWith({
    src: expect.stringMatching(/\/public\/second\.svg$/),
    signal: expect.any(AbortSignal),
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("follows new replies and growing attachments but preserves the position when reading older messages", () => {
  let height = 1000;
  let resized = () => {};
  const originalObserver = global.ResizeObserver;
  global.ResizeObserver = class {
    constructor(callback: () => void) {
      resized = callback;
    }
    observe() {}
    disconnect() {}
  } as any;
  const scrollHeight = jest
    .spyOn(HTMLElement.prototype, "scrollHeight", "get")
    .mockImplementation(() => height);
  const clientHeight = jest
    .spyOn(HTMLElement.prototype, "clientHeight", "get")
    .mockReturnValue(300);
  const initial = [
    {
      id: "assistant-message",
      description: "First answer",
      createdAt: "2026-10-13T00:00:00Z",
    },
  ];
  const view = (data: any[]) => (
    <div data-testid="pane" data-ai-chat-messages>
      <Component
        {...({ language: "en", data, requesterProfileId: "requester" } as any)}
      />
    </div>
  );
  try {
    const { rerender, unmount } = render(view(initial));
    const pane = screen.getByTestId("pane");
    expect(pane.scrollTop).toBe(1000);
    height = 1200;
    resized();
    expect(pane.scrollTop).toBe(1200);
    pane.scrollTop = 100;
    fireEvent.scroll(pane);
    height = 1400;
    resized();
    rerender(view([...initial]));
    expect(pane.scrollTop).toBe(100);
    rerender(
      view([
        ...initial,
        {
          id: "new-reply",
          description: "New answer",
          createdAt: "2026-10-13T00:00:01Z",
        },
      ]),
    );
    expect(pane.scrollTop).toBe(100);
    fireEvent.click(screen.getByRole("button", { name: "New messages" }));
    expect(pane.scrollTop).toBe(1400);
    unmount();
  } finally {
    global.ResizeObserver = originalObserver;
    scrollHeight.mockRestore();
    clientHeight.mockRestore();
  }
});

it("renders scoped authors and all files without reading generic relations", async () => {
  const authors = jest.requireMock(
    "@sps/social/relations/profiles-to-messages/frontend/component",
  ).Component;
  const messageFiles = jest.requireMock(
    "@sps/social/relations/messages-to-file-storage-module-files/frontend/component",
  ).Component;
  const { download } = jest.requireMock(
    "@sps/file-storage/models/file/sdk/client",
  ).api;
  authors.mockClear();
  messageFiles.mockClear();
  download.mockClear();
  const open = jest.fn();
  render(
    <Component
      {...({
        language: "en",
        data: [
          {
            id: "scoped-user-message",
            description: "References",
            authorProfileIds: ["requester"],
            attachments: [mockFiles[2], mockFiles[1], mockFiles[0]],
            createdAt: "2026-10-13T00:00:00Z",
          },
          {
            id: "scoped-assistant-message",
            description: "Answer",
            authorProfileIds: ["scoped-author"],
            attachments: [],
            createdAt: "2026-10-13T00:00:01Z",
          },
        ],
        requesterProfileId: "requester",
        onProfileOpen: open,
      } as any)}
    />,
  );
  expect(authors).not.toHaveBeenCalled();
  expect(messageFiles).not.toHaveBeenCalled();
  const gallery = screen.getByRole("list", { name: "Message attachments" });
  expect(
    within(gallery)
      .getAllByRole("button", { name: /^(Preview|Download) / })
      .map((link) => link.getAttribute("aria-label")),
  ).toEqual(["Preview Third.pdf", "Download Second.svg", "Preview First.png"]);
  fireEvent.click(screen.getByRole("button", { name: "About this assistant" }));
  expect(open).toHaveBeenCalledWith("scoped-author");

  fireEvent.click(within(gallery).getByRole("button", { name: "Preview First.png" }));
  const dialog = screen.getByRole("dialog", { name: "First.png" });
  expect(within(dialog).getByRole("img", { name: "First.png" }).getAttribute("src")).toMatch(/\/public\/first\.png$/);
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

  download.mockRejectedValueOnce(new Error("Download unavailable"));
  fireEvent.click(within(gallery).getByRole("button", { name: "Download Second.svg" }));
  expect((await within(gallery).findByRole("alert")).textContent).toBe(
    "The file could not be downloaded.",
  );
  expect(download).toHaveBeenCalledWith({
    src: expect.stringMatching(/\/public\/second\.svg$/),
    signal: expect.any(AbortSignal),
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

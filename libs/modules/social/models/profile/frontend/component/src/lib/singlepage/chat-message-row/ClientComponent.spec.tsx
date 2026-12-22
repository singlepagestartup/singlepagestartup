/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: social profile chat message markdown rendering.
 *
 * Given: an AI response contains Markdown lists and compact list headings.
 * When: the chat message row renders the response.
 * Then: list markers, paragraphs, and compact headings remain readable.
 */

import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Component, normalizeChatMessageMarkdown } from "./ClientComponent";

const mockRelationComponent = jest.fn<React.ReactNode, [any]>();
const mockFilesReader = jest.fn<React.ReactNode, [any]>();
jest.mock(
  "@sps/social/relations/messages-to-file-storage-module-files/frontend/component",
  () => ({
    Component: (props: any) => mockRelationComponent(props),
  }),
);
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: (props: any) =>
    props.variant === "find" ? (
      mockFilesReader(props)
    ) : (
      <span data-file-id={props.data.id} data-layout={props.layout}>
        {props.data.id}
      </span>
    ),
}));

jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: (props: {
    data: { title?: { en?: string }; adminTitle?: string; slug?: string };
  }) => {
    return (
      <span data-testid="profile-avatar">
        {(
          props.data.title?.en ||
          props.data.adminTitle ||
          props.data.slug ||
          "?"
        ).charAt(0)}
      </span>
    );
  },
}));

jest.mock("next/link", () => {
  return {
    __esModule: true,
    default: (props: {
      children: React.ReactNode;
      className?: string;
      href: string;
    }) => {
      return (
        <a className={props.className} href={props.href}>
          {props.children}
        </a>
      );
    },
  };
});

describe("GIVEN: social profile chat message markdown rendering", () => {
  let container: HTMLDivElement;
  let root: Root;
  let writeText: jest.Mock;

  beforeAll(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    mockRelationComponent.mockReset();
    mockFilesReader.mockReset();
    writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText,
      },
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows a read receipt on a sent message after another profile views it", () => {
    const view = (isOwnMessage: boolean, readers: string[]) => (
      <Component
        isServer={false}
        language="en"
        isOwnMessage={isOwnMessage}
        data={{ id: "sender", title: {}, subtitle: {} }}
        message={
          {
            id: "message",
            authorProfileIds: ["sender"],
            readerProfileIds: readers,
            attachments: [],
          } as any
        }
      />
    );
    act(() => root.render(view(true, ["sender"])));
    expect(container.querySelector('[title="Sent"]')).toBeTruthy();
    expect(container.querySelector('[title="Read"]')).toBeNull();
    act(() => root.render(view(true, ["sender", "reader"])));
    expect(container.querySelector('[title="Read"]')?.textContent).toBe("Read");
    act(() => root.render(view(false, ["sender", "reader"])));
    expect(container.querySelector('[title="Read"]')).toBeNull();
  });

  it("opens the reader list from the bubble and displays the receipt timestamp", async () => {
    const readAt = "2026-03-16T08:18:00.000Z";
    const presentation = {
      id: "reader",
      title: { en: "Alex" },
      subtitle: {},
      avatar: null,
    };
    await act(async () =>
      root.render(
        <Component
          isServer={false}
          language="en"
          isOwnMessage
          data={{ id: "sender", title: { en: "Pat" }, subtitle: {} }}
          message={
            {
              id: "m",
              description: "Hello",
              authorProfileIds: ["sender"],
              readerProfileIds: ["reader"],
              readReceipts: [{ profile: presentation, readAt }],
              attachments: [],
            } as any
          }
        />,
      ),
    );
    const text = container.querySelector("article .prose")!;
    await act(async () => {
      text.dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
      );
    });
    const panel = document.querySelector<HTMLElement>(
      '[role="dialog"][aria-label="Read by"]',
    );
    expect(panel?.textContent).toContain("Alex");
    expect(panel?.querySelector("time")?.dateTime).toBe(readAt);
    expect(panel?.querySelector('[data-testid="profile-avatar"]')).toBeTruthy();
  });

  it("renders ordered scoped files and skips the relation when the list was loaded", async () => {
    const files = [
      {
        id: "second",
        file: "/second.png",
        adminTitle: "Second.png",
        mimeType: "image/png",
      },
      {
        id: "first",
        file: "/first.png",
        adminTitle: "First.png",
        mimeType: "image/png",
      },
      {
        id: "brief",
        file: "/brief.md",
        adminTitle: "Brief.md",
        mimeType: "text/markdown",
      },
    ];
    const download = jest.fn().mockRejectedValue(new Error("Forbidden"));
    jest.doMock("client-only", () => ({}), { virtual: true });
    jest.doMock("server-only", () => ({}), { virtual: true });
    jest.doMock("@sps/file-storage/models/file/sdk/client", () => ({
      Provider: ({ children }: any) => children,
      api: {
        download,
        previewText: ({ file }: { file: (typeof files)[number] }) => ({
          data: file.id === "brief" ? "# Saved brief" : "",
          isPending: false,
        }),
      },
    }));
    jest.doMock("@sps/file-storage/models/file/sdk/server", () => ({ api: {} }));
    const fileComponent = jest.requireMock(
      "@sps/file-storage/models/file/frontend/component",
    );
    const ActualFile = jest.requireActual(
      "@sps/file-storage/models/file/frontend/component",
    ).Component;
    const originalFile = fileComponent.Component;
    const renderFile = jest
      .spyOn(fileComponent, "Component")
      .mockImplementation((props: any) =>
        props.variant === "find" ? originalFile(props) : <ActualFile {...props} />,
      );
    mockRelationComponent.mockImplementation((props) =>
      props.children({ data: [{ fileStorageModuleFileId: "brief" }] }),
    );
    mockFilesReader.mockImplementation((props) =>
      props.children({ data: [files[2]] }),
    );
    const view = (attachments: typeof files) => (
      <Component
        isServer={false}
        language="en"
        data={{ id: "profile", title: {}, subtitle: {} }}
        message={
          {
            id: "message",
            attachments,
          } as any
        }
      />
    );
    try {
      await act(async () => root.render(view(files)));
      const previews = container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Message attachments"] button',
      );
      expect(
        Array.from(previews, (button) => button.getAttribute("aria-label")),
      ).toEqual(["Preview Second.png", "Preview First.png", "Preview Brief.md"]);
      expect(
        container.querySelector('button[aria-label="Copy message"]'),
      ).toBeNull();
      await act(async () => previews[0].click());
      const denied = document.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(denied.textContent).toContain("Preview is unavailable");
      expect(denied.querySelector("img")).toBeNull();
      const downloadButton = Array.from(denied.querySelectorAll("button")).find(
        (button) => button.textContent === "Download",
      )!;
      await act(async () => downloadButton.click());
      expect(denied.textContent).toContain("The file could not be downloaded.");
      expect(download).toHaveBeenLastCalledWith({
        src: expect.stringMatching(/\/public\/second\.png$/),
        signal: expect.any(AbortSignal),
      });
      const closeButton = Array.from(denied.querySelectorAll("button")).find(
        (button) => button.textContent === "Close",
      )!;
      await act(async () => closeButton.click());
      await act(async () => previews[2].click());
      expect(document.querySelector('[role="dialog"] h1')?.textContent).toBe(
        "Saved brief",
      );
      await act(async () => root.render(view([])));
      expect(container.querySelector("ul")).toBeNull();
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      renderFile.mockRestore();
      jest.dontMock("@sps/file-storage/models/file/sdk/client");
      jest.dontMock("@sps/file-storage/models/file/sdk/server");
      jest.dontMock("client-only");
      jest.dontMock("server-only");
    }
  });

  it("renders files resolved through older message relations in their saved order after the caption", () => {
    mockRelationComponent.mockImplementation((props) =>
      props.children({
        data: [
          {
            id: "image-link",
            variant: "default",
            fileStorageModuleFileId: "photo",
          },
          {
            id: "document-link",
            variant: "default",
            fileStorageModuleFileId: "document",
          },
        ],
      }),
    );
    mockFilesReader.mockImplementation((props) =>
      props.children({ data: [{ id: "document" }, { id: "photo" }] }),
    );
    act(() =>
      root.render(
        <Component
          isServer={false}
          language="en"
          data={{ id: "profile", title: {}, subtitle: {} }}
          message={{ id: "legacy", description: "Caption" } as any}
        />,
      ),
    );
    expect(mockRelationComponent.mock.calls[0][0].apiProps.params).toEqual({
      filters: {
        and: [{ column: "messageId", method: "eq", value: "legacy" }],
      },
      orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
    });
    expect(
      mockFilesReader.mock.calls[0][0].apiProps.params.filters.and,
    ).toEqual([
      { column: "id", method: "inArray", value: ["photo", "document"] },
    ]);
    expect(container.textContent).toContain("Captionphotodocument");
    expect(
      Array.from(
        container.querySelectorAll('ul[aria-label="Message attachments"] > li'),
        (item) => item.textContent,
      ),
    ).toEqual(["photo", "document"]);
    const photo = container.querySelector('[data-file-id="photo"]');
    expect(
      photo
        ?.closest('[data-relation="messages-to-file-storage-module-files"]')
        ?.getAttribute("data-id"),
    ).toBe("image-link");
    expect(
      photo?.closest('[data-model="message"]')?.getAttribute("data-id"),
    ).toBe("legacy");
    expect(
      container
        .querySelector('[data-model="profile"]')
        ?.getAttribute("data-id"),
    ).toBe("profile");
    expect(container.querySelectorAll('[data-layout="message"]')).toHaveLength(
      2,
    );
  });

  it("places both protected files and generated results after the caption without a public file read", () => {
    for (const attachments of [[{ id: "private" }], undefined]) {
      act(() =>
        root.render(
          <Component
            isServer={false}
            language="en"
            data={{ id: "profile", title: {}, subtitle: {} }}
            attachmentsSlot={<span>Private image</span>}
            messageContentSlot={<span>Work result</span>}
            message={
              {
                id: "task",
                variant: "customer-work",
                description: "Caption",
                attachments,
              } as any
            }
          />,
        ),
      );
      expect(container.textContent).toContain("CaptionPrivate imageWork result");
      expect(
        container.querySelector('ul[aria-label="Message attachments"]'),
      ).toBeNull();
    }
    expect(mockRelationComponent).not.toHaveBeenCalled();
    expect(mockFilesReader).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "preserves line breaks and Markdown emphasis in human messages (own: %s)",
    (isOwnMessage) => {
      const profile = {
        id: "human",
        title: {},
        subtitle: {},
        variant: "default",
      } as any;
      act(() => {
        root.render(
          <Component
            isServer={false}
            language="en"
            data={profile}
            profile={isOwnMessage ? undefined : profile}
            isOwnMessage={isOwnMessage}
            message={
              {
                id: "message",
                description:
                  "First **line**\r\nSecond line\r\n\r\nSecond paragraph",
              } as any
            }
          />,
        );
      });

      const prose = container.querySelector(".prose");
      const paragraphs = prose?.querySelectorAll("p");
      expect(prose?.classList.contains("whitespace-pre-line")).toBe(true);
      expect(paragraphs?.[0].textContent).toBe("First line\nSecond line");
      expect(paragraphs?.[0].querySelector("strong")?.textContent).toBe("line");
      expect(paragraphs?.[1].textContent).toBe("Second paragraph");
    },
  );

  it("preserves line-leading typographic bullets in a work reply", () => {
    const description = [
      "Контекст • детали\nобычный перенос.",
      "",
      "Уточните\nвопросы:\n• Где\nвы работаете?\n• **Когда?**\n• [Как?](https://example.com)",
      "",
      "- Один\n- Два",
      "",
      "```text\nСтрока\n• пример\n```",
    ].join("\n");
    act(() =>
      root.render(
        <Component
          isServer={false}
          language="ru"
          data={{ id: "agent", title: {}, subtitle: {} }}
          message={{ id: "reply", workReplyKey: "result", description } as any}
        />,
      ),
    );
    const paragraphs = container.querySelectorAll(".prose p");
    expect(paragraphs[0].querySelector("br")).toBeNull();
    expect(paragraphs[1].firstChild?.textContent).toBe("Уточните\nвопросы:");
    const bulletLines = Array.from(
      paragraphs[1].querySelectorAll("br"),
      (br) => br.nextSibling?.textContent,
    );
    expect(bulletLines).toEqual(["• Где\nвы работаете?", "• ", "• "]);
    expect(paragraphs[1].querySelector("strong")?.textContent).toBe("Когда?");
    expect(paragraphs[1].querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com",
    );
    expect(container.querySelectorAll("ul.list-disc li")).toHaveLength(2);
    expect(container.querySelector("pre code")?.textContent).toContain(
      "Строка\n• пример",
    );
  });

  it("keeps each bullet on its own line in a single-paragraph reply", () => {
    act(() =>
      root.render(
        <Component
          isServer={false}
          language="ru"
          data={{ id: "agent", title: {}, subtitle: {} }}
          message={
            { id: "reply", description: "Вопросы:\n• Один\n• Два" } as any
          }
        />,
      ),
    );
    expect(container.querySelectorAll(".prose p br")).toHaveLength(2);
  });

  /**
   * BDD Scenario: compact list heading remains separated from body text.
   *
   * Given: the model emits a list item title followed by a soft line break.
   * When: the chat message normalizes Markdown before rendering.
   * Then: the title becomes a dedicated strong heading inside the list item.
   */
  test("When: compact list heading is normalized Then: body text is not glued to it", () => {
    const normalized = normalizeChatMessageMarkdown(
      "1. Суть продукта\nКладовка у дома — это хранение вещей рядом с жильем.",
    );

    expect(normalized).toContain("1. **Суть продукта**\n\n   Кладовка");
  });

  /**
   * BDD Scenario: Markdown list styling survives Tailwind reset.
   *
   * Given: the model response contains numbered Markdown list items.
   * When: the chat message row renders the response.
   * Then: ordered lists have explicit list styling and compact headings are separated.
   */
  test("When: message row renders Markdown Then: lists and compact headings are readable", () => {
    act(() => {
      root.render(
        <Component
          isServer={false}
          language="ru"
          data={
            {
              id: "profile-1",
              slug: "chat-gpt-1",
              variant: "artificial-intelligence",
              title: {},
              subtitle: {},
              description: {},
              adminTitle: "Chat GPT 1",
            } as any
          }
          message={
            {
              id: "message-1",
              createdAt: new Date("2026-06-17T07:26:00.000Z"),
              updatedAt: new Date("2026-06-17T07:26:00.000Z"),
              description:
                "1. Суть продукта\nКладовка у дома — это хранение вещей рядом с жильем.",
              interaction: {},
            } as any
          }
        />,
      );
    });

    const orderedList = container.querySelector("ol");
    const strong = container.querySelector("strong");

    expect(
      container
        .querySelector(".prose")
        ?.classList.contains("whitespace-pre-line"),
    ).toBe(false);
    expect(orderedList?.className).toContain("list-decimal");
    expect(strong?.textContent).toBe("Суть продукта");
    expect(container.textContent).toContain("Chat GPT 1");
    expect(container.textContent).not.toContain("chat-gpt-1");
    expect(container.textContent).toContain(
      "Кладовка у дома — это хранение вещей рядом с жильем.",
    );
  });

  /**
   * BDD Scenario: long message keeps avatar aligned to the top.
   *
   * Given: a long AI response is rendered in the message timeline.
   * When: the profile avatar is clickable.
   * Then: the avatar trigger is sticky and does not stretch to the row height.
   */
  test("When: message row renders a clickable profile avatar Then: avatar stays top aligned", () => {
    act(() => {
      root.render(
        <Component
          isServer={false}
          language="ru"
          onProfileOpen={jest.fn()}
          profile={
            {
              id: "profile-1",
              title: {},
              subtitle: {},
              slug: "chat-gpt-1",
              adminTitle: "Chat GPT 1",
            } as any
          }
          data={
            {
              id: "profile-1",
              slug: "chat-gpt-1",
              variant: "artificial-intelligence",
              title: {},
              subtitle: {},
              description: {},
              adminTitle: "Chat GPT 1",
            } as any
          }
          message={
            {
              id: "message-1",
              createdAt: new Date("2026-06-17T07:26:00.000Z"),
              updatedAt: new Date("2026-06-17T07:26:00.000Z"),
              description: "Long response\n\n".repeat(40),
              interaction: {},
            } as any
          }
        />,
      );
    });

    const avatarButton = container.querySelector(
      "button[aria-label='Открыть профиль «Chat GPT 1»']",
    );

    expect(avatarButton?.className).toContain("sticky");
    expect(avatarButton?.className).toContain("top-3");
    expect(avatarButton?.className).toContain("self-start");
    expect(avatarButton?.className).toContain("h-8");
    expect(avatarButton?.className).toContain("w-8");
  });

  it.each([false, true])(
    "opens the exact sender from name or avatar (own message %s)",
    (isOwnMessage) => {
      const profile = {
        id: isOwnMessage ? "manager" : "alice",
        slug: isOwnMessage ? "Manager" : "Alice",
        title: { en: isOwnMessage ? "rogwild" : "Alice" },
        subtitle: {},
      };
      const avatar = { id: "authorized-avatar" };
      const openProfile = jest.fn();
      act(() =>
        root.render(
          <Component
            isServer={false}
            language="en"
            data={profile}
            profile={profile as any}
            avatar={avatar as any}
            isOwnMessage={isOwnMessage}
            onProfileOpen={openProfile}
            message={{ id: "message", description: "Hello" } as any}
          />,
        ),
      );
      const buttons = container.querySelectorAll<HTMLButtonElement>(
        `button[aria-label="Open ${profile.title.en} profile"], button[title="${profile.title.en}"]`,
      );
      expect(buttons).toHaveLength(2);
      for (const button of Array.from(buttons)) {
        act(() => button.click());
        expect(openProfile).toHaveBeenLastCalledWith(
          profile,
          button,
          avatar,
          profile.title.en,
        );
      }
    },
  );

  test("departed sender presentations render without a private profile link or drawer action", () => {
    const onProfileOpen = jest.fn();
    act(() =>
      root.render(
        <Component
          isServer={false}
          language="en"
          data={{
            id: "former-profile",
            title: { en: "Former contributor" },
            subtitle: {},
          }}
          avatar={null}
          onProfileOpen={onProfileOpen}
          message={
            {
              id: "historical-message",
              description: "Saved history",
              interaction: {},
            } as any
          }
        />,
      ),
    );
    expect(container.textContent).toContain("Former contributor");
    expect(container.querySelector("a[href*='/social/profiles']")).toBeNull();
    expect(container.querySelector("button[aria-label*='profile']")).toBeNull();
    expect(onProfileOpen).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: message text can be copied from the timeline.
   *
   * Given: a rendered chat message contains source text.
   * When: the user clicks the copy message action.
   * Then: the original message description is written to the clipboard.
   */
  test("When: copy action is clicked Then: message description is copied", async () => {
    const description =
      "Да, кладовки могут быть бизнесом.\n\nНо важно считать экономику.";

    act(() => {
      root.render(
        <Component
          isServer={false}
          language="ru"
          isOwnMessage
          data={
            {
              id: "profile-1",
              slug: "chat-gpt-1",
              variant: "artificial-intelligence",
              title: {},
              subtitle: {},
              description: {},
              adminTitle: "Chat GPT 1",
            } as any
          }
          message={
            {
              id: "message-1",
              createdAt: new Date("2026-06-17T07:26:00.000Z"),
              updatedAt: new Date("2026-06-17T07:26:00.000Z"),
              description,
              interaction: {},
            } as any
          }
        />,
      );
    });

    const copyButton = container.querySelector(
      "button[aria-label='Скопировать сообщение']",
    );
    expect(container.querySelector("article")?.classList).toContain("ml-auto");

    await act(async () => {
      copyButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith(description);
    expect(
      container.querySelector("button[aria-label='Сообщение скопировано']"),
    ).not.toBeNull();
  });
});

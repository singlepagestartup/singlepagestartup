/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: chat profile MCP server editor.
 *
 * Given: an operator manages an AI profile from the chat sidebar.
 * When: the operator enables Exa alongside the local SinglePageStartup MCP server.
 * Then: the profile update receives both server identifiers.
 */

import { screen, within } from "@testing-library/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { McpServersDialog } from "./McpServersDialog";

describe("GIVEN: the chat profile MCP server editor", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    Object.defineProperty(globalThis, "ResizeObserver", {
      configurable: true,
      value: class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    });
  });

  beforeEach(() => {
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

  test.each([
    {
      language: "en",
      heading: "Edit MCP Servers",
      close: "Close",
      save: "Save",
      exa: "Web search · Exa",
      help: /Exa receives the search terms.*separate model charge/,
    },
    {
      language: "ru",
      heading: "Настройки серверов MCP",
      close: "Закрыть",
      save: "Сохранить",
      exa: "Поиск в интернете · Exa",
      help: /Exa получает поисковые запросы.*отдельный платный вызов модели/,
    },
  ])(
    "saves the MCP selection using the $language dialog",
    async ({ language, heading, close, save, exa, help }) => {
      const onSave = jest.fn();

      await act(async () => {
        root.render(
          <McpServersDialog
            language={language}
            assignedWork
            isOpen
            onOpenChange={jest.fn()}
            onSave={onSave}
            profile={
              {
                id: "profile-1",
                slug: "chat-gpt-1",
                variant: "artificial-intelligence",
                adminTitle: "Chat GPT 1",
                allowedMcpServerIds: ["singlepagestartup"],
              } as any
            }
          />,
        );
        await Promise.resolve();
      });

      const dialog = within(screen.getByRole("dialog", { name: heading }));
      const localMcp = dialog.getByRole("checkbox", {
        name: "SinglePageStartup MCP",
      });
      const webSearch = dialog.getByRole("checkbox", { name: exa });
      expect(dialog.getByRole("button", { name: close })).toBeTruthy();
      expect(dialog.getByText(help)).toBeTruthy();
      expect(localMcp.getAttribute("aria-checked")).toBe("true");
      expect(webSearch.getAttribute("aria-checked")).toBe("false");

      await act(async () => {
        webSearch.click();
        await Promise.resolve();
      });

      await act(async () => {
        dialog.getByRole("button", { name: save }).click();
        await Promise.resolve();
      });

      expect(onSave).toHaveBeenCalledWith(["singlepagestartup", "exa"]);
    },
  );

  test("preserves the assigned-work setting when saving the local MCP option from a personal chat", async () => {
    const onSave = jest.fn();
    await act(async () => {
      root.render(
        <McpServersDialog
          isOpen
          onOpenChange={jest.fn()}
          onSave={onSave}
          profile={{ id: "profile-1", allowedMcpServerIds: ["exa"] } as any}
        />,
      );
    });
    const dialog = within(
      screen.getByRole("dialog", { name: "Edit MCP Servers" }),
    );
    expect(
      dialog.queryByRole("checkbox", { name: "Web search · Exa" }),
    ).toBeNull();

    await act(async () => {
      dialog.getByRole("checkbox", { name: "SinglePageStartup MCP" }).click();
    });
    await act(async () => {
      dialog.getByRole("button", { name: "Save" }).click();
    });

    expect(onSave).toHaveBeenCalledWith(["exa", "singlepagestartup"]);
  });
});

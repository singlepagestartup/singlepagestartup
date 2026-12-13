/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IModel } from "@sps/website-builder/models/feature/sdk/model";
import { Component } from "./Component";

const mockLoadStarterKit = jest.fn();
const writeText = jest.fn().mockResolvedValue(undefined);

jest.mock("@tiptap/starter-kit", () => {
  mockLoadStarterKit();
  return jest.requireActual<typeof import("@tiptap/starter-kit")>(
    "@tiptap/starter-kit",
  );
});
jest.mock("@sps/ui-adapter", () => ({ Icon: () => null }));

function request(description: string) {
  return (
    <Component
      data={
        {
          id: "request",
          title: { en: "Build a project" },
          description: { en: description },
        } as IModel
      }
      dataSource="props"
      isServer
      language="en"
      variant="copy-request"
    />
  );
}

const requestDocument = JSON.stringify({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "First paragraph" }] },
    {
      type: "paragraph",
      content: [{ type: "text", text: "Second paragraph" }],
    },
  ],
});

beforeEach(() => {
  writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

it("loads TipTap only when the request card renders and preserves its server markup", async () => {
  expect(mockLoadStarterKit).not.toHaveBeenCalled();

  render(request(requestDocument));
  await screen.findByRole("button", { name: "Copy request" });

  expect(mockLoadStarterKit).toHaveBeenCalledTimes(1);
  const html = renderToStaticMarkup(request(requestDocument));
  expect(html).toContain("<p>First paragraph</p><p>Second paragraph</p>");
  expect(html).toMatch(/<button[^>]*>Copy request<\/button>/);
});

it.each([
  ["plain text", "  First line\nSecond line  ", "First line\nSecond line"],
  ["JSON string", JSON.stringify("  Write the draft  "), "Write the draft"],
  ["JSON document", requestDocument, "First paragraph\n\nSecond paragraph"],
  [
    "legacy HTML",
    "<p>Fix &amp; verify</p><p>Then<br>publish</p>",
    "Fix & verify\n\nThen\npublish",
  ],
])(
  "copies %s immediately when the button is clicked",
  async (_, source, expected) => {
    render(request(source));
    const button = await screen.findByRole("button", { name: "Copy request" });

    fireEvent.click(button);
    expect(writeText).toHaveBeenCalledWith(expected);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Request copied. Paste it into your coding agent.",
      );
    });
  },
);

it.each([
  "",
  "  ",
  '{"type":"text","text":"Not a document"}',
  '{"type":"doc","content":[{"type":"unknown"}]}',
])(
  "disables copying when there is no supported request text (%j)",
  async (source) => {
    render(request(source));
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Copy request",
    });

    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(writeText).not.toHaveBeenCalled();
  },
);

/** @jest-environment jsdom */

import { act, render } from "@testing-library/react";
import { WebMcp } from "./index";
import type { createSiteSearchTool } from "./site-search";

type Tool = ReturnType<typeof createSiteSearchTool>;

function registerOn(target: Document | Navigator) {
  const registerTool = jest.fn(
    (_tool: Tool, _options: { signal: AbortSignal }) => Promise.resolve(),
  );
  Object.defineProperty(target, "modelContext", {
    configurable: true,
    value: { registerTool },
  });
  return registerTool;
}

afterEach(() => {
  Reflect.deleteProperty(document, "modelContext");
  Reflect.deleteProperty(navigator, "modelContext");
});

it("registers the tool on the document and aborts registration on unmount", () => {
  const registerTool = registerOn(document);
  const fallback = registerOn(navigator);
  const { unmount } = render(<WebMcp />);

  expect(registerTool).toHaveBeenCalledTimes(1);
  expect(fallback).not.toHaveBeenCalled();
  const [tool, { signal }] = registerTool.mock.calls[0];
  expect(tool.name).toBe("search_site");
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});

it("uses navigator.modelContext when the document API is absent", () => {
  const registerTool = registerOn(navigator);
  const { unmount } = render(<WebMcp />);
  expect(registerTool).toHaveBeenCalledTimes(1);
  unmount();
  expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true);
});

it("keeps the page mounted when registration is rejected", async () => {
  const registerTool = registerOn(document);
  registerTool.mockRejectedValueOnce(new Error("unavailable"));
  await act(async () => {
    render(<WebMcp />);
  });
  expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true);
});

it("mounts without output in a browser without WebMCP", () => {
  const { container } = render(<WebMcp />);
  expect(container.firstChild).toBeNull();
});

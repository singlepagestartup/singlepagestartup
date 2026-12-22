/** @jest-environment jsdom */
/**
 * BDD Suite: the floating admin toolbar.
 * Given an administrator browsing public pages,
 * when they move the toolbar or open an admin section,
 * then the position belongs to their tab and session and the controls keep working.
 */
import { fireEvent, render, screen } from "@testing-library/react";

import { Component as Dashboard } from "./Dashboard";

let mockSession: string | undefined;

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  AUTHENTICATION_STORAGE_EVENT: "session-change",
  readAuthenticationTokens: () => ({ sessionId: mockSession }),
}));
jest.mock("@sps/shared-utils", () => ({ ADMIN_BASE_PATH: "/admin" }));
let mockPathname = "/ru";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));
jest.mock("./VisualEditor", () => ({
  Component: () => <div>Active editor</div>,
}));
jest.mock("@sps/shared-ui-shadcn", () =>
  jest.requireActual("@sps/shared-ui-shadcn/dropdown-menu"),
);

beforeEach(() => {
  mockSession = "first";
  mockPathname = "/ru";
  sessionStorage.clear();
  Object.assign(window, {
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    innerWidth: 1024,
    innerHeight: 768,
  });
  jest.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
  jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(46);
});

afterEach(() => jest.restoreAllMocks());

const handle = () => screen.getByRole("button", { name: "Переместить панель" });
const toolbar = () =>
  screen.getByRole("navigation", { name: "Администрирование" });
const location = () => toolbar().style.transform;

function moveGrip(x: number, y: number) {
  const grip = handle();
  grip.setPointerCapture = jest.fn();
  Object.assign(toolbar(), {
    getBoundingClientRect: () => new DOMRect(392, 710, 240, 46),
  });
  function pointer(type: string, clientX: number, clientY: number) {
    fireEvent(
      grip,
      Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), {
        pointerId: 1,
        isPrimary: true,
      }),
    );
  }
  pointer("pointerdown", 412, 730);
  pointer("pointermove", x, y);
  pointer("lostpointercapture", x, y);
}

it("keeps a drag across navigation and reload, but resets on a new sign-in", () => {
  const view = render(<Dashboard language="ru" isServer={false} />);
  expect(location()).toBe("translate(392px, 710px)");
  moveGrip(412, 180);
  expect(location()).toBe("translate(392px, 160px)");
  expect(screen.queryByText("Active editor")).toBeNull();
  expect(screen.queryByRole("menu")).toBeNull();
  mockPathname = "/ru/blog";
  view.rerender(<Dashboard language="ru" isServer={false} />);
  expect(location()).toBe("translate(392px, 160px)");
  view.unmount();
  render(<Dashboard language="ru" isServer={false} />);
  fireEvent(window, new Event("session-change"));
  expect(location()).toBe("translate(392px, 160px)");
  mockSession = "second";
  fireEvent(window, new Event("storage"));
  expect(location()).toBe("translate(392px, 710px)");
});

it("stays inside a smaller window and leaves the lower corners free after reset", () => {
  render(<Dashboard language="ru" isServer={false} />);
  moveGrip(1023, 0);
  expect(location()).toBe("translate(772px, 12px)");
  Object.assign(window, { innerWidth: 358, innerHeight: 739 });
  fireEvent(window, new Event("resize"));
  expect(location()).toBe("translate(106px, 12px)");
  fireEvent.doubleClick(handle());
  expect(location()).toBe("translate(59px, 613px)");
  expect(sessionStorage.length).toBe(0);
});

it("retains keyboard movement without storage and recenters after logout", () => {
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<Dashboard language="ru" isServer={false} />);
  const moveUp = () => {
    Object.assign(toolbar(), {
      getBoundingClientRect: () => new DOMRect(392, 710, 240, 46),
    });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    expect(location()).toBe("translate(392px, 700px)");
  };
  moveUp();
  fireEvent.keyDown(handle(), { key: "Home" });
  expect(location()).toBe("translate(392px, 710px)");
  moveUp();
  mockSession = undefined;
  fireEvent(window, new Event("session-change"));
  expect(location()).toBe("translate(392px, 710px)");
});

it("starts with ordinary browsing and drops page selection on navigation", async () => {
  const { rerender } = render(<Dashboard language="ru" isServer={false} />);
  const toggle = () => screen.getByRole("button", { name: "Edit" });
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(toggle());
  expect(await screen.findByText("Active editor")).toBeTruthy();
  expect(toggle().getAttribute("aria-pressed")).toBe("true");
  mockPathname = "/ru/another-page";
  rerender(<Dashboard language="ru" isServer={false} />);
  expect(screen.queryByText("Active editor")).toBeNull();
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
});

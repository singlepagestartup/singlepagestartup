/** @jest-environment jsdom */
/**
 * BDD Suite: Admin V2 access across tabs.
 * Given an administrator viewing Logs, when a different tab signs out,
 * the old role links and diagnostics must disappear without being read as
 * the next visitor. HTTP and the WebSocket transport are controlled.
 */
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { Component as Admin } from "./index";
import { Component as Revalidation } from "../revalidation";
import { queryClient } from "@sps/shared-frontend-client-api";
import { clientHost as rbacModuleSubjectClientHost } from "@sps/rbac/models/subject/sdk/model";

jest.mock("react-use-websocket", () => ({
  __esModule: true,
  ReadyState: { OPEN: 1 },
  default: () => ({
    readyState: 1,
    sendJsonMessage: () => {},
    getWebSocket: () => undefined,
  }),
}));
jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  useRouter: () => ({ replace: () => {} }),
  usePathname: () => "/en/admin/settings/logs",
  useSearchParams: () => new URLSearchParams(),
}));

const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const subject = id(1);
const role = id(2);
const links = Array.from({ length: 3 }, (_, i) => id(i + 3));
const at = new Date().toISOString();
const jwt = (who: string) =>
  "e30." +
  Buffer.from(
    JSON.stringify({
      subject: { id: who },
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url") +
  ".test";
const token = jwt(subject);
const guest = id(8);
const guestToken = jwt(guest);
const changeSession = async (value?: string, resume = false) => {
  await act(async () => {
    document.cookie = value
      ? "rbac.subject.jwt=" + value + "; path=/"
      : "rbac.subject.jwt=; max-age=0; path=/";
    if (resume) {
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
      window.dispatchEvent(new Event("focus"));
    } else {
      window.dispatchEvent(
        new StorageEvent("storage", { key: "rbac.subject.session" }),
      );
    }
  });
};
const respond = (data: unknown, status = 200, metadataOnly = false) =>
  new Response(JSON.stringify({ data, metadataOnly }), {
    status,
    headers: { "content-type": "application/json" },
  });
const previousMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
afterEach(() => {
  cleanup();
  queryClient.clear();
  if (previousMedia) Object.defineProperty(window, "matchMedia", previousMedia);
  else Reflect.deleteProperty(window, "matchMedia");
  document.cookie = "rbac.subject.jwt=; max-age=0; path=/";
  jest.restoreAllMocks();
});

it.each([
  ["logout", undefined, false],
  ["a direct switch to an anonymous session", guestToken, false],
  ["return to a suspended tab after logout", undefined, true],
] as const)(
  "closes Logs on %s and fetches fresh data on sign-in",
  async (_, next, resume) => {
    let message = "Sample request failed";
    const unexpected: string[] = [];
    const oldReads: string[] = [];
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }),
    });
    document.cookie = "rbac.subject.jwt=" + token + "; path=/";
    jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, options) => {
        const url = new URL(
          typeof input === "object" && "url" in input
            ? input.url
            : String(input),
        );
        const path = url.pathname;
        const authorized =
          new Headers(options?.headers).get("authorization") ===
          "Bearer " + token;
        if (
          url.origin !== rbacModuleSubjectClientHost ||
          (options?.method ?? "GET") !== "GET"
        )
          throw new Error("Unexpected origin or method");
        if (
          path === "/api/rbac/subjects/authentication/me" &&
          new Headers(options?.headers).get("authorization") ===
            "Bearer " + guestToken
        )
          return respond({ id: guest, authenticated: false });
        if (!authorized) oldReads.push(path);
        if (path === "/api/rbac/subjects/authentication/me")
          return respond(
            { id: subject, authenticated: true },
            authorized ? 200 : 401,
          );
        if (path === "/api/rbac/subjects/authentication/is-authorized")
          return respond({ ok: true, public: false }, authorized ? 200 : 403);
        if (path === "/api/rbac/subjects-to-roles")
          return respond(
            links.map((id) => ({ id })),
            200,
            true,
          );
        for (const link of links)
          if (path === "/api/rbac/subjects-to-roles/" + link)
            return respond(
              { id: link, subjectId: subject, roleId: role },
              authorized ? 200 : 403,
            );
        if (path === "/api/rbac/roles")
          return respond([{ id: role }], 200, true);
        if (path === "/api/rbac/roles/" + role)
          return respond({ id: role, slug: "admin" }, authorized ? 200 : 403);
        if (path === "/api/rbac/subjects/diagnostics/events")
          return respond(
            {
              serverTime: at,
              until: at,
              events: [
                {
                  eventId: id(9),
                  event: "api.error",
                  summary: message,
                  occurredAt: at,
                  status: 500,
                },
              ],
            },
            authorized ? 200 : 401,
          );
        if (path === "/api/rbac/subjects/diagnostics/summary")
          return respond(
            {
              serverTime: at,
              until: at,
              total: 1,
              facets: { status: [], route: [], event: [], summary: [] },
              routes: [],
              bins: [],
            },
            authorized ? 200 : 401,
          );
        unexpected.push(path);
        throw new Error("Unexpected request " + path);
      });
    render(
      <>
        <Revalidation language="en" isServer={false} />
        <Admin language="en" isServer={false} url="/admin/settings/logs" />
      </>,
    );
    expect(
      await screen.findByText("Sample request failed", {}, { timeout: 3000 }),
    ).not.toBeNull();
    await changeSession(next, resume);
    await waitFor(() =>
      expect(screen.queryByText("Sample request failed")).toBeNull(),
    );
    message = "New session event";
    await changeSession(token);
    expect(await screen.findByText("New session event")).not.toBeNull();
    expect(screen.queryByText("Sample request failed")).toBeNull();
    expect(unexpected).toEqual([]);
    expect(oldReads).toEqual([]);
  },
);

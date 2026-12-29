/**
 * @jest-environment jsdom
 *
 * Given a signed-in administrator, exercise the Settings route with real
 * subject SDK readers, Radix tabs and panels. Only HTTP is controlled.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import type { IDiagnosticEvent } from "@sps/shared-utils";

let Settings: typeof import("./index").SettingsPageComponent;
let queryClient: typeof import("@sps/shared-frontend-client-api").queryClient;
const token = `e30.${Buffer.from(JSON.stringify({ sub: "administrator" })).toString("base64url")}.test`;
const origin = "https://api.logs.test";
const previous = [
  process.env.NEXT_PUBLIC_API_SERVICE_URL,
  process.env.API_SERVICE_URL,
];
const at = "2026-12-22T11:00:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
const event: IDiagnosticEvent = {
  eventId: id(1),
  occurredAt: at,
  event: "api.error",
  status: 500,
  actor: "subject",
  subjectId: id(3),
  requestId: id(2),
  code: "ETIMEDOUT",
  operation: { stage: "message.persist" },
  elapsedMs: 241,
};
const row = { ...event, summary: "Message request timed out" };
const other = {
  eventId: id(4),
  occurredAt: at,
  event: "api.telegram.unavailable",
  summary: "Telegram alert failed",
};
const metadata = { until: at, serverTime: at };
const summary = {
  ...metadata,
  total: 2,
  bins: [
    {
      start: "2026-12-22T10:00:00.000Z",
      end: at,
      server: 1,
      client: 0,
      other: 1,
    },
  ],
  facets: {
    status: [
      { value: "500", count: 1 },
      { value: "none", count: 1 },
    ],
    event: [],
    summary: [],
    route: [],
  },
  routes: [],
};
const calls: URL[] = [];
const respond = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), {
    status,
    headers: { "content-type": "application/json" },
  });
let denied = false;
let unavailable = false;
let detailStatus = 200;
let removed = false;
let defaults: ReturnType<typeof queryClient.getDefaultOptions>;
const previousMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
beforeAll(async () => {
  process.env.NEXT_PUBLIC_API_SERVICE_URL = origin;
  process.env.API_SERVICE_URL = "http://internal.test";
  ({ queryClient } = await import("@sps/shared-frontend-client-api"));
  ({ SettingsPageComponent: Settings } = await import("./index"));
});
beforeEach(() => {
  defaults = queryClient.getDefaultOptions();
  removed = false;
  queryClient.setDefaultOptions({ queries: { retry: false } });
  denied = false;
  unavailable = false;
  detailStatus = 200;
  window.history.replaceState(null, "", "/en/admin/settings/logs");
  calls.length = 0;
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
  document.cookie = `rbac.subject.jwt=${token}; path=/`;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(
      typeof input === "object" && "url" in input ? input.url : String(input),
    );
    calls.push(url);
    const base = "/api/rbac/subjects/diagnostics/";
    if (url.origin === origin && url.pathname === "/api/rbac/subjects/" + id(3))
      return removed
        ? respond({}, 404)
        : respond({
            id: id(3),
            slug: "demo-member",
            variant: "default",
            createdAt: at,
            updatedAt: at,
          });
    if (
      url.origin === origin &&
      url.pathname.startsWith("/api/rbac/subjects-to-identities")
    )
      return respond(
        url.pathname.endsWith("/count")
          ? 1
          : [
              {
                id: id(5),
                subjectId: id(3),
                identityId: id(6),
                variant: "default",
                createdAt: at,
                updatedAt: at,
              },
            ],
      );
    if (
      url.origin === origin &&
      url.pathname === "/api/rbac/identities/" + id(6)
    )
      return respond({
        id: id(6),
        identifier: "member@example.test",
        provider: "email_and_password",
        variant: "default",
        createdAt: at,
        updatedAt: at,
      });
    if (url.origin === origin && url.pathname === "/api/rbac/identities")
      return respond([
        {
          id: id(6),
          identifier: "member@example.test",
          provider: "email_and_password",
          variant: "default",
          createdAt: at,
          updatedAt: at,
        },
      ]);
    if (
      denied ||
      url.origin !== origin ||
      options?.method !== "GET" ||
      new Headers(options.headers).get("authorization") !== `Bearer ${token}`
    )
      return respond({}, 403);
    if (unavailable) return respond({}, 503);
    if (url.pathname === base + "events/" + id(1) && detailStatus !== 200)
      return respond({}, detailStatus);
    if (url.pathname === base + "summary") return respond(summary);
    if (url.pathname === base + "events")
      return respond({ ...metadata, events: [row, other] });
    if (url.pathname === base + "events/" + id(1))
      return respond({
        ...metadata,
        record: event,
        related: [row, other],
        requestCount: 2,
        subjectCount: 1,
      });
    if (url.pathname === base + "events/" + id(4))
      return respond({
        ...metadata,
        record: {
          eventId: other.eventId,
          occurredAt: at,
          event: other.event,
          requestId: id(2),
        },
        related: [row, other],
        requestCount: 2,
        subjectCount: 0,
      });
    return respond({}, 404);
  });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  queryClient.setDefaultOptions(defaults);
  if (previousMedia) Object.defineProperty(window, "matchMedia", previousMedia);
  else Reflect.deleteProperty(window, "matchMedia");
  document.cookie = "rbac.subject.jwt=; max-age=0; path=/";
  jest.restoreAllMocks();
});
afterAll(() => {
  if (previous[0]) process.env.NEXT_PUBLIC_API_SERVICE_URL = previous[0];
  else delete process.env.NEXT_PUBLIC_API_SERVICE_URL;
  if (previous[1]) process.env.API_SERVICE_URL = previous[1];
  else delete process.env.API_SERVICE_URL;
});
async function open() {
  render(<Settings language="ru" logs />);
  expect(screen.getAllByRole("main")).toHaveLength(1);
  const target = await screen.findByRole("button", {
    name: /Message request timed out/,
  });
  fireEvent.click(target);
  return screen.findByRole("dialog", { name: row.summary });
}

it("keeps the language in the link and uses a shared time boundary before reading detail", async () => {
  const dialog = await open();
  expect(within(dialog).getByText("241 ms")).toBeTruthy();
  expect(
    within(dialog).getByRole("button", { name: "Open RBAC subject " + id(3) }),
  ).toBeTruthy();
  expect(calls.map((c) => c.pathname.split("/").pop())).toEqual([
    "events",
    "summary",
    id(1),
  ]);
  expect(calls[1].searchParams.get("until")).toBe(at);
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Same request ID (2)" }),
  );
  await waitFor(() =>
    expect(
      calls.some(
        (url) =>
          url.searchParams.get("period") === "retention" &&
          url.searchParams.get("scope") === "requestId" &&
          url.searchParams.get("query") === id(2),
      ),
    ).toBe(true),
  );
  expect(screen.getByRole("link", { name: "Logs" }).getAttribute("href")).toBe(
    "/ru/admin/settings/logs",
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("opens only explicitly selected events and preserves the parent relation on return", async () => {
  const dialog = await open();
  fireEvent.mouseDown(within(dialog).getByRole("tab", { name: /Relations/ }), {
    button: 0,
  });
  fireEvent.mouseDown(
    within(dialog).getByRole("tab", { name: "Same request ID" }),
    { button: 0 },
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: /Telegram alert failed/ }),
  );
  const linked = await screen.findByRole("dialog", { name: other.summary });
  expect(within(linked).queryByText("Requested by")).toBeNull();
  fireEvent.click(within(linked).getByRole("button", { name: "Event" }));
  expect(
    within(dialog)
      .getByRole("tab", { name: "Same request ID" })
      .getAttribute("aria-selected"),
  ).toBe("true");
});
it("recovers both the list and the chart after one retry in a fixed window", async () => {
  window.history.replaceState(null, "", "#until=" + encodeURIComponent(at));
  render(<Settings language="en" logs />);
  await screen.findByRole("button", { name: /Message request timed out/ });
  await screen.findByText(/^2 events ·/);
  unavailable = true;
  await act(async () => {
    await queryClient.refetchQueries({ type: "active" });
  });
  const retry = await screen.findByRole("button", { name: "Retry" });
  unavailable = false;
  fireEvent.click(retry);
  await waitFor(() =>
    expect(screen.queryByText(/Could not refresh the log/)).toBeNull(),
  );
  expect(
    screen.getByRole("button", { name: /Message request timed out/ }),
  ).toBeTruthy();
});

it("keeps the active error and rows on a failed refresh, then clears both on access denial", async () => {
  const panel = await open();
  const table = screen.getByRole("table", {
    name: "Error events",
    hidden: true,
  });
  unavailable = true;
  await act(async () => {
    await queryClient.refetchQueries({ type: "active" });
  });
  await within(panel).findByText(/Could not refresh this event/);
  expect(within(panel).getByText("241 ms")).toBeTruthy();
  expect(table.isConnected).toBe(true);
  unavailable = false;
  detailStatus = 403;
  await act(async () => {
    await queryClient.refetchQueries({ type: "active" });
  });
  await screen.findByText("You do not have permission to view this log.");
  expect(panel.isConnected).toBe(false);
  expect(table.isConnected).toBe(false);
  detailStatus = 200;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByRole("dialog", { name: row.summary });
});

it("restores filters on Back and opens an unavailable event from a copied link", async () => {
  const params = new URLSearchParams({
    period: "retention",
    scope: "requestId",
    query: id(2),
    status: JSON.stringify({ exclude: ["403"] }),
  });
  window.history.replaceState(null, "", "#" + params);
  const panel = await open();
  const link = window.location.href;
  const target = new URLSearchParams(new URL(link).hash.slice(1));
  expect(target.get("eventId")).toBe(id(1));
  expect(calls[0].searchParams.get("status")).toBe('{"exclude":["403"]}');
  expect(calls[0].searchParams.get("query")).toBe(id(2));
  expect(new URL(link).search).toBe("");

  window.history.back();
  await waitFor(() => expect(panel.isConnected).toBe(false));
  expect(screen.getByDisplayValue(id(2))).toBeTruthy();
  cleanup();
  queryClient.clear();
  detailStatus = 404;
  window.history.replaceState(null, "", link);
  render(<Settings language="en" logs />);
  await screen.findByText(
    "Event unavailable. The log retains events for 14 days.",
  );
  expect(screen.queryByText("241 ms")).toBeNull();
});

it("keeps all other values when one status is unchecked, then restores All", async () => {
  render(<Settings language="en" logs />);
  await screen.findByRole("button", { name: /Message request timed out/ });
  const filter = screen.getByRole("button", { name: "Filter by Status" });
  fireEvent.keyDown(filter, { key: "ArrowDown" });
  const item = await screen.findByRole("menuitemcheckbox", { name: /500/ });
  fireEvent.click(item);
  await waitFor(() => {
    const url = calls
      .filter((entry) => entry.pathname.endsWith("/events"))
      .at(-1);
    expect(url?.searchParams.get("status")).toBe('{"exclude":["500"]}');
  });
  fireEvent.click(await screen.findByRole("menuitem", { name: "All" }));
  await waitFor(() => {
    const url = calls
      .filter((entry) => entry.pathname.endsWith("/events"))
      .at(-1);
    expect(url?.searchParams.has("status")).toBe(false);
  });
});

it("hides previous rows after access is revoked", async () => {
  render(<Settings language="en" logs />);
  await screen.findByRole("button", { name: /Message request timed out/ });
  denied = true;
  fireEvent.click(screen.getByRole("button", { name: "Refresh events" }));
  await screen.findByText("You do not have permission to view this log.");
  expect(screen.queryByText(row.summary)).toBeNull();
});

it("opens the caller’s real Subject relations and follows identityId without losing the log", async () => {
  const dialog = await open();
  fireEvent.click(
    within(dialog).getByRole("button", { name: /Open RBAC subject/ }),
  );
  const subject = await screen.findByRole("dialog", { name: "Subject" });
  const identities = await within(subject).findByRole(
    "tab",
    { name: "Identities" },
    { timeout: 3500 },
  );
  expect(identities.getAttribute("aria-selected")).toBe("true");
  expect(within(subject).getByRole("tab", { name: "Roles" })).toBeTruthy();
  fireEvent.click(
    await within(subject).findByRole("button", { name: "Subject" }),
  );
  const nestedSubject = await screen.findByRole("dialog", { name: "Subject" });
  expect(
    (
      await within(nestedSubject).findByRole("tab", { name: "Details" })
    ).getAttribute("aria-selected"),
  ).toBe("true");
  fireEvent.click(
    within(nestedSubject).getByRole("button", { name: "Subject" }),
  );
  await waitFor(() => expect(nestedSubject.isConnected).toBe(false));
  fireEvent.click(
    await within(subject).findByRole("button", { name: "Identity" }),
  );
  const identity = await screen.findByRole("dialog", { name: "Identity" });
  await waitFor(() =>
    expect(
      calls.some((url) => url.pathname === "/api/rbac/identities/" + id(6)),
    ).toBe(true),
  );
  fireEvent.click(within(identity).getByRole("button", { name: "Subject" }));
  expect(identities.getAttribute("aria-selected")).toBe("true");
  fireEvent.click(within(subject).getByRole("button", { name: "Event" }));
  expect(within(dialog).getByText("241 ms")).toBeTruthy();
});

it("keeps the confirmed UUID if the Subject no longer exists", async () => {
  removed = true;
  const dialog = await open();
  fireEvent.click(
    within(dialog).getByRole("button", { name: /Open RBAC subject/ }),
  );
  const subject = await screen.findByRole("dialog", { name: "Subject" });
  const alert = await within(subject).findByRole("alert");
  expect(alert.textContent).toContain(id(3));
  expect(
    calls.some((url) =>
      url.pathname.startsWith("/api/rbac/subjects-to-identities"),
    ),
  ).toBe(false);
});

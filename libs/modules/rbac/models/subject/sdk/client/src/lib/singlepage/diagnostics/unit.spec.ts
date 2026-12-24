/**
 * @jest-environment jsdom
 *
 * Given: an administrator reading a diagnostic event and summary
 * When: the session changes, access is revoked or the retention deadline arrives
 * Then: previous results disappear before the next response.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { diagnosticEvents, diagnosticSummary } from ".";
import type { IDiagnosticPage, IDiagnosticSummary } from "@sps/shared-utils";

const mockEvents = jest.fn();
const mockSummary = jest.fn();
let mockSession: { jwt?: string; revision?: string };
const sessionEvent = "sps-rbac-auth-storage-change";
const period = { period: "hour" } as const;
const page: IDiagnosticPage = {
  serverTime: "2026-12-20T01:00:00.000Z",
  until: "2026-12-20T01:00:00.000Z",
  events: [],
};
const summary: IDiagnosticSummary = {
  serverTime: page.serverTime,
  until: page.until,
  total: 0,
  bins: [],
  facets: { event: [], route: [], status: [], summary: [] },
  routes: [],
};

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  clientHost: "https://public.example.test",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    diagnosticEvents: (...props: unknown[]) => mockEvents(...props),
    diagnosticSummary: (...props: unknown[]) => mockSummary(...props),
  },
}));
jest.mock("../authentication/persist-authentication-tokens", () => ({
  AUTHENTICATION_STORAGE_EVENT: "sps-rbac-auth-storage-change",
  readAuthenticationTokens: () => mockSession,
}));

beforeEach(() => {
  mockSession = { jwt: "mock-access-one", revision: "mock-session-one" };
  mockEvents.mockReset().mockResolvedValue(page);
  mockSummary.mockReset().mockResolvedValue(summary);
});
afterEach(() => jest.restoreAllMocks());

function setup() {
  const client = new QueryClient();
  const hook = renderHook(
    () => ({
      events: diagnosticEvents(period),
      summary: diagnosticSummary(period),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    },
  );
  return { client, ...hook };
}

it("replaces a session's reads without exposing its cached result to the next login", async () => {
  const { client, result } = setup();
  await waitFor(() => expect(result.current.events.data).toEqual(page));
  const cached = client.getQueryCache().getAll();
  expect(cached.every((query) => query.meta?.persist === false)).toBe(true);
  expect(JSON.stringify(cached.map((query) => query.queryKey))).not.toContain(
    "mock-access-one",
  );
  mockEvents.mockImplementation(() => new Promise(() => {}));
  mockSummary.mockImplementation(() => new Promise(() => {}));
  act(() => {
    mockSession = { jwt: "mock-access-two", revision: "mock-session-two" };
    window.dispatchEvent(new Event(sessionEvent));
  });
  expect(result.current.events.data).toBeUndefined();
  expect(result.current.summary.data).toBeUndefined();
  await waitFor(() => {
    expect(mockEvents).toHaveBeenLastCalledWith(
      period,
      expect.objectContaining({
        host: "https://public.example.test",
        options: expect.objectContaining({
          headers: new Headers({ Authorization: "Bearer mock-access-two" }),
        }),
      }),
    );
    expect(client.getQueryCache().getAll()).not.toContain(cached[0]);
  });
});

it("clears every old diagnostic result after an administrator loses access", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.summary.data).toEqual(summary));
  await waitFor(() => expect(result.current.events.data).toEqual(page));
  mockEvents.mockRejectedValueOnce(
    Object.assign(new Error("Access denied"), { status: 403 }),
  );
  await act(async () => {
    await result.current.events.refetch();
  });
  await waitFor(() => {
    expect(result.current.events.error).toMatchObject({ status: 403 });
    expect(result.current.events.data).toBeUndefined();
    expect(result.current.summary.data).toBeUndefined();
  });
});

it("discards cached rows when an access cookie expires without a storage event", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.events.data).toEqual(page));
  mockEvents.mockImplementation(() => new Promise(() => {}));
  mockSummary.mockImplementation(() => new Promise(() => {}));
  mockSession = { revision: mockSession.revision };
  await waitFor(
    () => {
      expect(result.current.events.data).toBeUndefined();
      expect(result.current.summary.data).toBeUndefined();
      expect(mockEvents).toHaveBeenCalledTimes(1);
      expect(mockSummary).toHaveBeenCalledTimes(1);
    },
    { timeout: 2500 },
  );
});

it("hides expired rows before the refresh completes after a suspended tab returns", async () => {
  const data = { ...page, expiresAt: "2026-12-20T01:00:10.000Z" };
  mockEvents.mockResolvedValueOnce(data);
  mockEvents.mockImplementation(() => new Promise(() => {}));
  const { result } = setup();
  await waitFor(() => expect(result.current.events.data).toEqual(data));
  jest.spyOn(Date, "now").mockReturnValue(Date.now() + 11000);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  await waitFor(() => {
    expect(result.current.events.data).toBeUndefined();
    expect(mockEvents).toHaveBeenCalledTimes(2);
  });
});

it("updates every visible counter after slow delivery and tab resume without a full refresh per event", async () => {
  const base = Date.parse(summary.serverTime);
  const local = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(local);
  mockSummary.mockImplementationOnce(async () => {
    clock.mockReturnValue(local + 1500);
    return {
      ...summary,
      total: 3,
      expiresAt: new Date(base + 1000).toISOString(),
      bins: [
        {
          start: summary.serverTime,
          end: summary.serverTime,
          server: 3,
          client: 0,
          other: 0,
        },
      ],
      routes: [{ route: "none", count: 3, last: summary.serverTime }],
      facets: { ...summary.facets, status: [{ value: "500", count: 3 }] },
      aging: {
        refreshAt: base + 60000,
        changes: [1000, 2000].map((offset) => ({
          at: base + offset,
          indices: { status: 0 },
          bucket: { bin: 0, group: "server", selected: true },
          route: 0,
        })),
      },
    };
  });
  const { result, unmount, client } = setup();
  await waitFor(() => expect(result.current.summary.data?.total).toBe(2));
  clock.mockReturnValue(local + 3000);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current.summary.data).toMatchObject({
    total: 1,
    bins: [{ server: 1 }],
    routes: [{ count: 1 }],
    facets: { status: [{ count: 1 }] },
  });
  expect(mockSummary).toHaveBeenCalledTimes(1);
  unmount();
  client.clear();
});

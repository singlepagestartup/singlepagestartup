/**
 * Given: configured private and public API addresses
 * When: a diagnostic reader submits filters or an event ID
 * Then: the request reaches the selected API with the bearer alone and no-store.
 */
import { diagnosticEvents, diagnosticSummary, diagnosticEvent } from ".";

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  ...jest.requireActual("@sps/rbac/models/subject/sdk/model"),
  serverHost: "https://api.example.test/internal/",
  clientHost: "https://public.example.test/gateway",
  route: "/api/rbac/subjects",
}));

afterEach(() => jest.restoreAllMocks());

it("uses the public API origin and retains an explicitly empty filter array", async () => {
  const data = {
    serverTime: "2026-12-20T01:00:00.000Z",
    until: "2026-12-20T01:00:00.000Z",
    events: [],
  };
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data }));
  await expect(
    diagnosticEvents(
      { period: "hour", event: [], status: ["500", "none"] },
      {
        host: "https://public.example.test/gateway",
        options: {
          cache: "force-cache",
          headers: {
            Authorization: "Bearer mock-session",
            "X-RBAC-SECRET-KEY": "synthetic-operator",
            "X-SPS-Consistency": "1",
          },
        },
      },
    ),
  ).resolves.toEqual(data);
  const [target, init] = fetcher.mock.calls[0];
  const url = new URL(String(target));
  expect(url.pathname).toBe("/gateway/api/rbac/subjects/diagnostics/events");
  expect(url.origin).toBe("https://public.example.test");
  expect(url.searchParams.get("event")).toBe("[]");
  expect(url.searchParams.get("status")).toBe('["500","none"]');
  expect(init).toMatchObject({
    method: "GET",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
    authorization: "Bearer mock-session",
    "cache-control": "no-store",
  });
});

it("rejects foreign API origins without transmitting credentials", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch");
  await expect(
    diagnosticSummary(
      { period: "retention" },
      {
        host: "https://other.example.test",
        options: { headers: { Authorization: "Bearer synthetic" } },
      },
    ),
  ).rejects.toThrow("Expected a configured API host");
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([401, 403, 404, 503])(
  "preserves HTTP error %s for the diagnostic view",
  async (status) => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        Response.json({ error: "Diagnostics request refused" }, { status }),
      );
    await expect(
      diagnosticEvent("ca95b5fa-69a5-43af-99d7-d0ad3bb0277f"),
    ).rejects.toMatchObject({ status });
  },
);

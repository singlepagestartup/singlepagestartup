/**
 * Given: a configured store containing only a deployment's safe diagnostics.
 * When: an authenticated read supplies a filter, page cursor or event ID.
 * Then: the service forwards only bounded validated inputs and keeps failures private.
 */
import { InvalidDiagnosticsQuery } from "@sps/providers-db/diagnostics";
import { Service } from ".";

const uuid = "ca95b5fa-69a5-43af-99d7-d0ad3bb0277f";
const until = "2026-12-20T01:00:00.000Z";

function setup() {
  const store = {
    events: jest
      .fn()
      .mockResolvedValue({ serverTime: until, until, events: [] }),
    detail: jest.fn().mockResolvedValue(undefined),
    summary: jest.fn(),
  };
  const factory = jest.fn(() => store);
  return { service: new Service(factory), store, factory };
}

it("keeps precise ID search, filter and pagination values with the deployment's store", async () => {
  const { service, store } = setup();
  await service.events(
    new URLSearchParams({
      query: uuid.toUpperCase(),
      scope: "requestId",
      route: '{"exclude":["GET /example"]}',
      status: '["500","none"]',
      event: "[]",
      until,
      cursor: "opaque-token",
      limit: "50",
    }),
  );
  expect(store.events).toHaveBeenCalledWith({
    period: "retention",
    query: uuid,
    scope: "requestId",
    status: ["500", "none"],
    route: { exclude: ["GET /example"] },
    event: [],
    until,
    cursor: "opaque-token",
    limit: 50,
  });
  await service.summary(new URLSearchParams({ period: "hour", bin: "29" }));
  expect(store.summary).toHaveBeenCalledWith({ period: "hour", bin: 29 });
});

it.each([
  "query=ca95b5fa",
  "scope=route",
  "period=all",
  "source=other-installation",
  "limit=101",
  "limit=50&limit=100",
  "limit=0",
  "period=day&bin=24",
  "period=hour&bin=2.5",
  "cursor=opaque-token",
  "until=not-a-date",
  "status=500",
  'status=["other"]',
  'status={"exclude":["other"]}',
  'event={"exclude":"runtime.error"}',
])(
  "refuses an invalid read (%s) before accessing the store",
  async (params) => {
    const { service, factory } = setup();
    await expect(
      service.events(new URLSearchParams(params)),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(factory).not.toHaveBeenCalled();
  },
);

it("returns a generic 404 for an absent or expired detail and refuses a scope passed in its URL", async () => {
  const { service, store } = setup();
  await expect(
    service.detail(uuid, new URLSearchParams()),
  ).rejects.toMatchObject({
    status: 404,
  });
  await expect(
    service.detail(uuid, new URLSearchParams({ source: "other-installation" })),
  ).rejects.toMatchObject({ status: 400 });
  expect(store.detail).toHaveBeenCalledTimes(1);
  expect(store.detail).toHaveBeenCalledWith(uuid);
});

it("maps an invalid cursor to 400 and a source failure to a generic 503", async () => {
  const { service, store } = setup();
  store.events.mockRejectedValueOnce(new InvalidDiagnosticsQuery());
  await expect(
    service.events(new URLSearchParams({ until, cursor: "unknown-token" })),
  ).rejects.toMatchObject({ status: 400 });
  store.events.mockRejectedValueOnce(
    new Error("synthetic private driver failure"),
  );
  await expect(service.events(new URLSearchParams())).rejects.toMatchObject({
    status: 503,
    message: "Internal error. Diagnostics source unavailable",
  });
});

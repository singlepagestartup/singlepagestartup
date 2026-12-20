/**
 * BDD Suite: Consistency HTTP routes and delivery startup.
 *
 * Given query refs and a credential submitted to the API
 * When the caller requests a lease check or operator diagnostics
 * Then the response reports confirmed renewals or the relevant API error.
 */
import { Hono } from "hono";
import { PostgresError } from "postgres";
import { logger } from "@sps/backend-utils";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import {
  createConsistencyRuntime,
  ExceptionFilter,
} from "@sps/shared-backend-api";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { CONSISTENCY_LEASE_MS } from "@sps/shared-utils";
import { Middleware } from "./index";

jest.mock("@hono/bun", () => ({
  upgradeWebSocket: () => (c: any) => c.text("Upgrade required", 426),
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_ERROR_DETAILS: "brief",
  BUG_SERVICE_TELEGRAM_BOT_TOKEN: undefined,
  RBAC_JWT_SECRET: undefined,
  RBAC_SECRET_KEY: "operator-test-key",
}));
jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getPostgresClient: jest.fn(),
}));

function registerRoutes(runtime: ReturnType<typeof createConsistencyRuntime>) {
  const middleware = new Middleware({
    runtime,
    revalidation: { revalidateTags: jest.fn() },
  });
  const app = new Hono();
  app.use(middleware.init());
  middleware.registerRoutes(app);
  return { app, middleware };
}

function setup() {
  const runtime = {
    middleware: () => async (_c: any, next: any) => next(),
    metrics: () => ({ connections: 0 }),
    store: {
      diagnostics: jest.fn(async () => ({ epoch: "epoch" })),
      assertCoverage: jest.fn(async () => {}),
    },
    start: jest.fn(),
  };
  return { ...registerRoutes(runtime as any), runtime };
}

describe("HTTP lease renewal", () => {
  const authorization = "Bearer session";
  const status = {
    epoch: "lease-epoch",
    cursor: "17",
    oldest: "15",
    degraded: true,
    lagMs: 2501,
  };
  const now = Date.parse("2026-12-16T12:00:00.000Z");
  const deadlock = new PostgresError({
    code: "40P01",
    message: "deadlock detected",
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function setupRenewal() {
    jest.spyOn(Date, "now").mockReturnValue(now);
    const transaction = jest
      .fn<Promise<{ ref: string }[]>, []>()
      // The short lease has already expired when PostgreSQL selects the rows.
      .mockResolvedValue([{ ref: "live-lease" }]);
    const begin = jest.fn(
      async (
        _mode: string,
        run: (sql: typeof transaction) => Promise<unknown>,
      ) => run(transaction),
    );
    jest.mocked(getPostgresClient).mockReturnValueOnce({
      begin,
    } as unknown as ReturnType<typeof getPostgresClient>);
    const store = new ConsistencyStore();
    jest.spyOn(store, "status").mockResolvedValue(status);
    const verifyAuthorization = jest.fn<Promise<void>, [string]>();
    verifyAuthorization.mockResolvedValue(undefined);
    const runtime = createConsistencyRuntime({
      store,
      verifyAuthorization,
      cache: { get: jest.fn(), set: jest.fn(), delByPrefix: jest.fn() },
    });
    const { app } = registerRoutes(runtime);
    const filter = new ExceptionFilter();
    app.onError((error, c) => filter.catch(error, c));
    const request = (body: unknown) =>
      app.request("/api/consistency/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authorization,
        },
        body: JSON.stringify(body),
      });
    return { begin, request, runtime, verifyAuthorization };
  }

  it("rejects malformed refs and renews after a deadlock", async () => {
    const { begin, request, runtime, verifyAuthorization } = setupRenewal();
    begin.mockRejectedValueOnce(deadlock);

    expect((await request(null)).status).toBe(400);
    expect((await request({ refs: [1] })).status).toBe(400);
    expect((await request({ refs: Array(101).fill("ref") })).status).toBe(400);
    expect(verifyAuthorization).not.toHaveBeenCalled();
    expect(runtime.store.status).not.toHaveBeenCalled();
    expect(begin).not.toHaveBeenCalled();

    const response = await request({ refs: ["short-lease", "live-lease"] });

    expect(verifyAuthorization.mock.calls).toEqual([[authorization]]);
    expect(begin).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        ...status,
        refs: ["short-lease"],
        renewedRefs: ["live-lease"],
        expiresAt: new Date(now + CONSISTENCY_LEASE_MS).toISOString(),
      },
    });
  });

  it("returns the API's 500 after renewal attempts run out", async () => {
    const { begin, request, runtime, verifyAuthorization } = setupRenewal();
    begin.mockRejectedValue(deadlock);
    const errorEvent = jest
      .spyOn(logger, "errorEvent")
      .mockImplementation(() => undefined);

    const response = await request({ refs: ["short-lease", "live-lease"] });
    const body = await response.json();

    expect(verifyAuthorization.mock.calls).toEqual([[authorization]]);
    expect(begin).toHaveBeenCalledTimes(3);
    expect(response.status).toBe(500);
    expect(body).toEqual({
      requestId: expect.any(String),
      path: "/api/consistency/check",
      method: "POST",
      status: 500,
      error: "Internal error.",
    });
    expect(errorEvent.mock.calls).toEqual([
      [expect.objectContaining({ event: "consistency.renew.exhausted" })],
      [
        expect.objectContaining({
          event: "api.error",
          requestId: body.requestId,
          status: 500,
        }),
      ],
    ]);
    expect(runtime.metrics()).toMatchObject({
      clientFailures: 0,
      dispatchFailures: 0,
    });
  });
});

it("keeps diagnostics operator-only", async () => {
  const { app, runtime } = setup();
  expect((await app.request("/api/consistency/status")).status).toBe(401);
  expect(runtime.store.diagnostics).not.toHaveBeenCalled();
  const response = await app.request("/api/consistency/status", {
    headers: { "X-RBAC-SECRET-KEY": "operator-test-key" },
  });
  expect(await response.json()).toEqual({
    data: { epoch: "epoch", connections: 0 },
  });
});
it("starts delivery only after database capture coverage passes", async () => {
  const { runtime, middleware } = setup();
  runtime.store.assertCoverage.mockRejectedValueOnce(
    new Error("Missing capture"),
  );
  await expect(middleware.start()).rejects.toThrow("Missing capture");
  expect(runtime.start).not.toHaveBeenCalled();
  await middleware.start();
  expect(runtime.start).toHaveBeenCalledTimes(1);
});

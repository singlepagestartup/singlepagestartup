/**
 * BDD Suite for Agent cron requests.
 * Given an API with the Agent route and global middleware
 * When a caller submits a tick or retries it while work is running
 * Then the route enforces permissions and rate limits and starts one run.
 */
jest.mock("nanoid", () => ({ nanoid: () => "test-request-id" }));
jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-internal-key",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    authenticationIsAuthorized: jest.fn(
      async (props: { options?: { headers?: HeadersInit } }) => {
        const key = new Headers(props.options?.headers).get(
          "X-RBAC-SECRET-KEY",
        );
        if (key === "test-internal-key") {
          return { ok: true, public: false };
        }
        if (key) {
          throw new Error("Validation error. Unauthorized");
        }
        throw new Error("Forbidden error. No permission");
      },
    ),
  },
}));
jest.mock("@sps/rbac/models/execution/sdk/server", () => ({
  api: { runCron: jest.fn() },
}));

import { Hono } from "hono";
import { ExceptionFilter } from "@sps/shared-backend-api";
import { websocketManager } from "@sps/backend-utils";
import { api as broadcastModuleChannelApi } from "@sps/broadcast/models/channel/sdk/server";
import { api as rbacModuleExecutionApi } from "@sps/rbac/models/execution/sdk/server";
import {
  IsAuthorizedMiddleware,
  ObserverMiddleware,
  RevalidationMiddleware,
} from "@sps/middlewares";
import { App } from "@sps/agent/models/agent/backend/app/api/src/lib/app";
import { Configuration } from "@sps/agent/models/agent/backend/app/api/src/lib/configuration";
import { Controller } from "@sps/agent/models/agent/backend/app/api/src/lib/controller/startup";
import { Service as AgentRun } from "@sps/agent/models/agent/backend/app/api/src/lib/service/singlepage/agent-run";
import type { IModel as IAgent } from "@sps/agent/models/agent/sdk/model";

async function createApp() {
  const service = {
    cronQueue: { tick: jest.fn() },
    agentRun: {
      startHandler: jest.fn(async () => jest.fn()),
      markFinished: jest.fn(),
    },
  };
  const model = new App(
    new ExceptionFilter(),
    new Controller(
      service as unknown as ConstructorParameters<typeof Controller>[0],
    ),
    new Configuration(),
  );
  await model.init();
  const app = new Hono();
  app.use(new ObserverMiddleware().init());
  app.use(new RevalidationMiddleware().init());
  app.use(new IsAuthorizedMiddleware().init());
  app.route("/api/agent/agents", model.hono);
  return { app, model, service };
}

afterEach(() => {
  jest.restoreAllMocks();
});

const operatorTick = {
  method: "POST",
  headers: { "X-RBAC-SECRET-KEY": "test-internal-key" },
};

it("coalesces authorized concurrent ticks before looking up the queue", async () => {
  const { app, service } = await createApp();
  const observer = jest
    .spyOn(broadcastModuleChannelApi, "find")
    .mockResolvedValue([]);
  const broadcast = jest
    .spyOn(websocketManager, "broadcastMessage")
    .mockImplementation(() => {});
  const clock = jest.spyOn(Date, "now").mockReturnValue(60_000);
  const responses = await Promise.all(
    Array.from({ length: 20 }, () =>
      app.request("/api/agent/agents/cron", operatorTick),
    ),
  );
  expect(responses.every((r) => r.status === 204)).toBe(true);
  expect(service.cronQueue.tick).toHaveBeenCalledTimes(1);
  expect(observer).toHaveBeenCalledTimes(1);
  const broadcasts = broadcast.mock.calls.length;
  expect(broadcasts).toBeGreaterThan(0);
  clock.mockReturnValue(120_000);
  expect(
    (await app.request("/api/agent/agents/cron", operatorTick)).status,
  ).toBe(204);
  expect(service.cronQueue.tick).toHaveBeenCalledTimes(2);
  expect(observer).toHaveBeenCalledTimes(2);
  expect(broadcast).toHaveBeenCalledTimes(broadcasts * 2);
});

it("applies the minute limit only to POST on the Agent cron route", async () => {
  const { model, service } = await createApp();
  jest.spyOn(Date, "now").mockReturnValue(60_000);
  expect((await model.hono.request("/cron", { method: "PUT" })).status).toBe(
    404,
  );
  for (const headers of [
    undefined,
    { Authorization: "Bearer authorized-for-other-routes" },
  ]) {
    const response = await model.hono.request("/cron", {
      method: "POST",
      headers,
    });
    expect(response.status).toBe(403);
  }
  expect(service.cronQueue.tick).not.toHaveBeenCalled();
  expect((await model.hono.request("/cron", operatorTick)).status).toBe(204);
  expect((await model.hono.request("/cron", { method: "PUT" })).status).toBe(
    404,
  );
  expect(service.cronQueue.tick).toHaveBeenCalledTimes(1);
});

it.each([
  ["GET", "/api/agent/agents/cron"],
  ["POST", "/api/agent/agents/cron"],
  ["POST", "/api/agent/agents/dummy"],
  ["POST", "/api/agent/agents/rbac-module-executions-check"],
])("keeps %s %s protected", async (method, path) => {
  const { app, service } = await createApp();
  expect((await app.request(path, { method })).status).toBe(403);
  expect(service.cronQueue.tick).not.toHaveBeenCalled();
});

it("rejects an incorrect operator key through the global permission gate", async () => {
  const { app, service } = await createApp();
  const response = await app.request("/api/agent/agents/cron", {
    method: "POST",
    headers: { "X-RBAC-SECRET-KEY": "wrong-key" },
  });
  expect(response.status).toBe(400);
  expect(service.cronQueue.tick).not.toHaveBeenCalled();
});

it("completes the claimed Agent run after the RBAC worker accepts it", async () => {
  const { model, service } = await createApp();
  const host = new Hono();
  host.route("/api/agent/agents", model.hono);
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    return host.request(input, init);
  });
  const run = new AgentRun({ channel: {} as never });
  const dispatched = await run.dispatch({
    agent: { slug: "rbac-module-executions-check" } as IAgent,
    runId: "scheduled-run",
  });
  expect(dispatched.status).toBe("finished");
  expect(service.agentRun.startHandler).toHaveBeenCalledWith({
    slug: "rbac-module-executions-check",
    runId: "scheduled-run",
  });
  const request = jest.mocked(rbacModuleExecutionApi.runCron).mock
    .lastCall?.[0];
  const headers = new Headers(request?.options?.headers);
  expect(request?.options?.redirect).toBe("error");
  expect(headers.get("X-RBAC-SECRET-KEY")).toBe("test-internal-key");
  expect(service.agentRun.markFinished).toHaveBeenCalledWith({
    slug: "rbac-module-executions-check",
    runId: "scheduled-run",
    result: { status: 204, ok: true },
  });
});

it("preserves the caller's permissions when RBAC refuses an execution check", async () => {
  const { model } = await createApp();
  jest
    .mocked(rbacModuleExecutionApi.runCron)
    .mockRejectedValueOnce(
      new Error("Forbidden error. No execution permission"),
    );
  const response = await model.hono.request("/rbac-module-executions-check", {
    method: "POST",
    headers: { Authorization: "Bearer test-subject" },
  });
  const request = jest.mocked(rbacModuleExecutionApi.runCron).mock
    .lastCall?.[0];
  const headers = new Headers(request?.options?.headers);
  expect(headers.get("Authorization")).toBe("Bearer test-subject");
  expect(headers.has("X-RBAC-SECRET-KEY")).toBe(false);
  expect(response.status).toBe(403);
});

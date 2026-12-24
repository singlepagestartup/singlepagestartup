/**
 * BDD Suite: diagnostic retention via the Agent controller.
 * Given an RBAC decision, when cleanup is requested, only a private grant
 * can start the operation and a scheduled run must still own its lease.
 */
import { Hono } from "hono";
import { DefaultApp } from "@sps/shared-backend-api";
import { RBAC_PUBLIC_CONTEXT_KEY } from "@sps/shared-utils";
import { runIdHeader } from "@sps/agent/models/agent/sdk/model";
import { Controller } from "..";
import type { Service } from "../../../service";

it("requires a private grant and completes a scheduled cleanup only on the current lease", async () => {
  const purgeExpiredDiagnostics = jest.fn().mockResolvedValue({ deleted: 42 });
  const stop = jest.fn();
  const agentRun = {
    startHandler: jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue(stop),
    markFinished: jest.fn().mockResolvedValue(true),
  };
  const controller = new Controller({
    purgeExpiredDiagnostics,
    agentRun,
  } as unknown as Service);
  const routes = new DefaultApp({} as any, controller as any, {} as any);
  routes.useRoutes();
  const app = new Hono<{
    Variables: Record<typeof RBAC_PUBLIC_CONTEXT_KEY, boolean>;
  }>();
  let isPublic = true;
  app.use(async (c, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, isPublic);
    await next();
  });
  app.route("/", routes.hono);
  const run = () =>
    app.request("/diagnostics-purge-expired", {
      method: "POST",
      headers: { [runIdHeader]: "run-1" },
      body: JSON.stringify({ source: "another", days: 0 }),
    });
  expect((await run()).status).toBe(403);
  expect(agentRun.startHandler).not.toHaveBeenCalled();
  isPublic = false;
  expect((await run()).status).toBe(409);
  expect(purgeExpiredDiagnostics).not.toHaveBeenCalled();
  expect(await (await run()).json()).toEqual({
    data: { ok: true, skipped: false },
  });
  expect(purgeExpiredDiagnostics).toHaveBeenCalledWith();
  expect(purgeExpiredDiagnostics).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(agentRun.markFinished).toHaveBeenCalledWith(
    expect.objectContaining({
      slug: "diagnostics-purge-expired",
      runId: "run-1",
    }),
  );

  const manual = await app.request("/diagnostics-purge-expired", {
    method: "POST",
  });
  expect(await manual.json()).toEqual({ data: { ok: true, skipped: false } });
  expect(purgeExpiredDiagnostics).toHaveBeenCalledTimes(2);
  expect(agentRun.startHandler).toHaveBeenCalledTimes(2);
  expect(agentRun.markFinished).toHaveBeenCalledTimes(1);
});

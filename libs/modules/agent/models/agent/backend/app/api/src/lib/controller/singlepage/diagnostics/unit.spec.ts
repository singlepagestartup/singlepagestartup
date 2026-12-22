import { Hono } from "hono";
import { RequestOperatorSecret } from "@sps/rbac/models/subject/backend/app/middlewares";
import { runIdHeader } from "@sps/agent/models/agent/sdk/model";
import { AgentRun } from "../../../../../../middlewares";
import type { Service } from "../../../service";
import { Handler } from "../../startup/diagnostics";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "fixture-operator",
}));

/** Given a scheduled cleanup, only a valid operator with a current run can claim it. */
it("refuses guests and lost leases, then closes the run after one bounded purge", async () => {
  const purgeExpiredDiagnostics = jest.fn().mockResolvedValue({ deleted: 42 });
  const stop = jest.fn();
  const agentRun = {
    startHandler: jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue(stop),
    markFinished: jest.fn().mockResolvedValue(true),
  };
  const handler = new Handler({
    purgeExpiredDiagnostics,
  } as unknown as Service);
  const app = new Hono();
  const path = "/diagnostics-purge-expired";
  app.post(
    path,
    new RequestOperatorSecret().init(),
    new AgentRun({ agentRun }).init(),
    (c) => handler.execute(c),
  );
  const run = (authorized: boolean) =>
    app.request(path, {
      method: "POST",
      headers: {
        [runIdHeader]: "run-1",
        ...(authorized ? { "X-RBAC-SECRET-KEY": "fixture-operator" } : {}),
      },
      body: JSON.stringify({ source: "another", days: 0 }),
    });
  expect((await run(false)).status).toBe(403);
  expect(agentRun.startHandler).not.toHaveBeenCalled();
  expect((await run(true)).status).toBe(409);
  expect(purgeExpiredDiagnostics).not.toHaveBeenCalled();
  expect(await (await run(true)).json()).toEqual({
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
});

import { Hono } from "hono";
import { Handler } from "./index";
import type { Service } from "../../../../service";
import { RequestOperatorSecret } from "@sps/rbac/models/subject/backend/app/middlewares";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-operator-secret",
}));

/** Given a scheduled IndexNow Agent, only its operator can invoke the Page scan. */
it("runs the scheduled operation for the operator and refuses a guest request", async () => {
  const scan = jest.fn().mockResolvedValue({ status: "complete" });
  const handler = new Handler({
    modules: { host: { page: { indexing: { scan } } } },
  } as unknown as Service);
  const app = new Hono();
  app.post(
    "/host-module-page-indexnow",
    new RequestOperatorSecret().init(),
    (c) => handler.execute(c),
  );
  const guest = await app.request("/host-module-page-indexnow", {
    method: "POST",
  });
  expect(guest.status).toBe(403);
  expect(scan).not.toHaveBeenCalled();
  const operator = await app.request("/host-module-page-indexnow", {
    method: "POST",
    headers: { "X-RBAC-SECRET-KEY": "test-operator-secret" },
  });
  expect(operator.status).toBe(200);
  expect(await operator.json()).toEqual({ data: { ok: true } });
  expect(scan).toHaveBeenCalledWith({ scheduled: true });
  scan.mockResolvedValue({ status: "complete", error: "indexnow-429" });
  expect(
    (
      await app.request("/host-module-page-indexnow", {
        method: "POST",
        headers: { "X-RBAC-SECRET-KEY": "test-operator-secret" },
      })
    ).status,
  ).toBe(502);
});

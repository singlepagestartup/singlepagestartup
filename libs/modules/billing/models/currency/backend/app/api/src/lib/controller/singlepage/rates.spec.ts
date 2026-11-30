jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "currency-test-service",
}));

import { ExceptionFilter } from "@sps/shared-backend-api";
import { App } from "../../app";
import { Configuration } from "../../configuration";
import type { Service } from "../../service";
import { Controller } from "./index";

const currencyId = "43eff303-a5a2-4cf8-9863-affcd2000e38";
const quoteCurrencyId = "552d252f-dc8b-43f3-a78d-394bd4c8dbac";

function fixture() {
  const service = {
    refreshRates: jest
      .fn()
      .mockResolvedValue({ status: "imported", inserted: 2 }),
    rateHistory: jest
      .fn()
      .mockResolvedValue([
        { observedAt: new Date("2025-01-01T04:00:00Z"), rate: "83.22" },
      ]),
  };
  const model = new App(
    new ExceptionFilter(),
    new Controller(service as unknown as Service),
    new Configuration(),
  );
  model.useRoutes();
  return { app: model.hono, service };
}

it("requires the operator secret before requesting a currency refresh", async () => {
  const { app, service } = fixture();
  const path = `/${currencyId}/rates/refresh`;
  expect((await app.request(path, { method: "POST" })).status).toBe(401);
  expect(service.refreshRates).not.toHaveBeenCalled();
  const response = await app.request(path, {
    method: "POST",
    headers: { "X-RBAC-SECRET-KEY": "currency-test-service" },
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: { status: "imported", inserted: 2 },
  });
  expect(service.refreshRates).toHaveBeenCalledWith(currencyId);
});

it("reads the bounded window in the requested direction without caching the result", async () => {
  const { app, service } = fixture();
  const query = new URLSearchParams({
    quoteCurrencyId,
    provider: "simulated",
    from: "2025-01-01T00:00:00Z",
    to: "2025-01-02T00:00:00Z",
    limit: "40",
  });
  const path = `/${currencyId}/rates`;
  const response = await app.request(`${path}?${query}`);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(service.rateHistory).toHaveBeenCalledWith({
    baseCurrencyId: currencyId,
    quoteCurrencyId,
    provider: "simulated",
    from: new Date(query.get("from")!),
    to: new Date(query.get("to")!),
    limit: 40,
  });
  expect(await response.json()).toEqual({
    data: [{ observedAt: "2025-01-01T04:00:00.000Z", rate: "83.22" }],
  });
  query.set("from", query.get("to")!);
  expect((await app.request(`${path}?${query}`)).status).toBe(400);
  query.set("from", "2024-12-31T23:00:00Z");
  query.set("limit", "1001");
  expect((await app.request(`${path}?${query}`)).status).toBe(400);
  expect(service.rateHistory).toHaveBeenCalledTimes(1);
});

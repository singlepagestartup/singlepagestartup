import { createAppAssembly } from "@sps/shared-backend-api";
import { bootstrap, createService } from "./bootstrap";
import { Controller } from "./controller/startup";

jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getDrizzle: jest.fn(() => ({})),
}));

it("mounts the inherited Startup controller with only the task history administrator read", async () => {
  const assembly = createAppAssembly();
  const service = createService(assembly);
  const events = {
    find: jest.fn(async () => []),
    count: jest.fn(async () => 0),
    findById: jest.fn(async () => null),
    append: jest.fn(async () => ({})),
  };
  service.configureEvents(events);

  const { app, service: resolved } = await bootstrap(assembly);
  expect(resolved).toBe(service);
  expect(app.controller).toBeInstanceOf(Controller);
  expect(app.controller.service).toBe(service);

  const read = await app.hono.request("/admin-records");
  expect(read.status).toBe(200);
  expect(await read.json()).toEqual({ data: [] });
  expect(events.find).toHaveBeenCalledTimes(1);

  const id = "00000000-0000-4000-8000-000000000001";
  for (const [path, method] of [
    ["/", "GET"],
    [`/${id}`, "GET"],
    ["/", "POST"],
    [`/${id}`, "PATCH"],
    [`/${id}`, "DELETE"],
  ]) {
    expect((await app.hono.request(path, { method })).status).toBe(404);
  }
  expect(events.find).toHaveBeenCalledTimes(1);
  expect(events.append).not.toHaveBeenCalled();
});

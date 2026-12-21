import { createAppAssembly } from "@sps/shared-backend-api";
import { bootstrap, createService } from "./bootstrap";
import { Controller } from "./controller/startup";

jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getDrizzle: jest.fn(() => ({})),
}));

it("mounts the inherited Startup controller with standard administrative CRUD and preserves workflow immutability", async () => {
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

  const read = await app.hono.request("/");
  expect(read.status).toBe(200);
  expect(await read.json()).toEqual({ data: [] });
  expect(events.find).toHaveBeenCalledTimes(1);

  const id = "00000000-0000-4000-8000-000000000001";
  const routes = app.controller.httpRoutes.map(
    ({ method, path, administratorOnly }) => ({
      method,
      path,
      administratorOnly,
    }),
  );
  expect(routes).toEqual(
    expect.arrayContaining([
      { method: "GET", path: "/", administratorOnly: true },
      { method: "GET", path: "/:uuid", administratorOnly: true },
      { method: "POST", path: "/", administratorOnly: true },
      { method: "PATCH", path: "/:uuid", administratorOnly: true },
      { method: "DELETE", path: "/:uuid", administratorOnly: true },
    ]),
  );
  expect(routes.some(({ path }) => path === "/admin-records")).toBe(false);
  expect((await app.hono.request(`/${id}`)).status).toBe(404);
  await expect(service.create()).rejects.toThrow(
    "Task history is written by task commands",
  );
  await expect(service.update()).rejects.toThrow("Task history is immutable");
  await expect(service.delete()).rejects.toThrow("Task history is immutable");
  expect(events.find).toHaveBeenCalledTimes(1);
  expect(events.append).not.toHaveBeenCalled();
});

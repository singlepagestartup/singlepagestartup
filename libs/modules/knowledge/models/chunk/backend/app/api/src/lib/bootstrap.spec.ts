import { createAppAssembly } from "@sps/shared-backend-api";
import { bootstrap, createService } from "./bootstrap";
import { Controller } from "./controller/startup";
import { Service } from "./service";

jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getDrizzle: jest.fn(() => ({})),
}));

it("uses the Chunk Startup controller and the effective service in an HTTP request", async () => {
  const assembly = createAppAssembly();
  const service = createService(assembly);
  const find = jest
    .spyOn(Controller.prototype, "find")
    .mockImplementation(async function (this: Controller, context) {
      expect(this.service).toBe(service);
      return context.json({ data: ["chunk-startup"] });
    });
  try {
    const { app, service: resolved } = await bootstrap(assembly);
    expect(resolved).toBe(service);
    expect(app.controller).toBeInstanceOf(Controller);
    expect(app.controller.service).toBe(service);
    expect(service).toBeInstanceOf(Service);
    const response = await app.hono.request("/");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: ["chunk-startup"],
    });
    expect(find).toHaveBeenCalledTimes(1);
    expect(createService(assembly)).toBe(service);
  } finally {
    find.mockRestore();
  }
});

import { Controller } from "./controller";
import { Hono } from "hono";

it("keeps the administrative list and routes bulk corrections to the record service", async () => {
  const record = { id: "fixture", variant: "reservation" };
  const find = jest.fn().mockResolvedValue([record]);
  const update = jest.fn().mockResolvedValue(record);
  const controller = new Controller({ find, update } as never);
  const app = new Hono();
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }
  const list = await app.request("/admin-records");
  expect(list.status).toBe(200);
  expect(await list.json()).toEqual({ data: [record] });
  const body = new FormData();
  body.set(
    "data",
    JSON.stringify([{ id: record.id, data: { variant: record.variant } }]),
  );
  const response = await app.request("/bulk", { method: "PATCH", body });
  expect(response.status).toBe(200);
  expect(update).toHaveBeenCalledWith({
    id: record.id,
    data: { variant: record.variant },
  });
});

import { Hono } from "hono";
import { Handler } from "./protected-widgets";

const widgetId = "61ed455d-8cce-458f-9992-a12e1fcb449a";
const input = {
  title: { en: "Private notes" },
  description: {},
  expectedUpdatedAt: "2026-01-02T03:04:05.123Z",
};

function fixture() {
  const list = jest.fn(async () => ({ items: [], total: 0 }));
  const detail = jest.fn(async () => ({ id: widgetId }));
  const update = jest.fn(async () => ({ id: widgetId }));
  const handler = new Handler({
    list,
    detail,
    update,
  } as unknown as ConstructorParameters<typeof Handler>[0]);
  const app = new Hono();
  app.get("/", (c) => handler.list(c));
  app.get("/:widgetId", (c) => handler.detail(c));
  app.patch("/:widgetId", (c) => handler.update(c));
  const patch = (data: unknown) =>
    app.request(`/${widgetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    });
  return { app, list, detail, update, patch };
}

it("parses bounded list filters and rejects malformed ids and pagination", async () => {
  const { app, list, detail } = fixture();
  const result = await app.request("/?search=%20Notes%20&offset=2&limit=5");
  expect(result.status).toBe(200);
  expect(list).toHaveBeenCalledWith({ search: "Notes", offset: 2, limit: 5 });
  expect((await app.request("/?limit=101")).status).toBe(422);
  expect((await app.request("/bad-id")).status).toBe(422);
  expect(detail).not.toHaveBeenCalled();
});

it("rejects extra fields and non-ISO versions and skips PATCH action logging", async () => {
  const { update, patch } = fixture();
  expect((await patch({ ...input, variant: "default" })).status).toBe(422);
  expect(
    (await patch({ ...input, expectedUpdatedAt: "yesterday" })).status,
  ).toBe(422);
  expect(update).not.toHaveBeenCalled();
  const response = await patch(input);
  expect(response.status).toBe(200);
  expect(response.headers.get("X-SPS-SKIP-ACTION-LOGGER")).toBe("1");
  expect(update).toHaveBeenCalledWith(widgetId, input);
});

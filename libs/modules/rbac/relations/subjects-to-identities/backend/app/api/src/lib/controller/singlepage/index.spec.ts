import { Hono } from "hono";
import { drizzle } from "drizzle-orm/pg-proxy";
import { ParseQueryMiddleware } from "@sps/shared-backend-api";
import { Controller } from "../";
import { Configuration } from "../../configuration";
import { Repository } from "../../repository";
import { Service } from "../../service";

const id = "00000000-0000-4000-8000-000000000448";
const subjectId = "00000000-0000-4000-8000-000000000449";
const identityId = "00000000-0000-4000-8000-000000000450";

function setup(rows: (string | null)[][] = []) {
  const query = jest.fn(async (_sql: string, _params: unknown[]) => ({ rows }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  const lock = jest
    .spyOn(repository, "withProviderSubjectLock")
    .mockImplementation(async (_subjectId, run) => run());
  const service = new Service(repository);
  const controller = new Controller(service);
  const app = new Hono();
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes)
    app.on(method, path, handler);
  return { app, query, service, lock };
}

it.each([
  ["subjectId", subjectId],
  ["identityId", identityId],
])(
  "returns only relation IDs and the variant for %s",
  async (column, value) => {
    const { app, query } = setup([
      [id, "provider-connection", subjectId, identityId],
    ]);
    const params = new URLSearchParams({
      "filters[and]": JSON.stringify([{ column, method: "eq", value }]),
      "orderBy[and]": JSON.stringify([{ column: "id", method: "desc" }]),
      limit: "10",
      offset: "5",
    });
    const response = await app.request("/admin-records?" + params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [{ id, variant: "provider-connection", subjectId, identityId }],
    });
    const [sql, values] = query.mock.calls[0];
    expect(sql).not.toMatch(/terms|password|version|external_account|join/i);
    expect(values).toEqual([value, 10, 5]);
  },
);

it.each(["ownerId", "storeId", "terms", "externalAccount", "version"])(
  "rejects filters on %s",
  async (column) => {
    const { app, query } = setup();
    const params = new URLSearchParams({
      "filters[and]": JSON.stringify([{ column, method: "eq", value: id }]),
    });
    const response = await app.request("/admin-records?" + params);
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  },
);

it("keeps all provider variants outside generic CRUD reads and deletes", async () => {
  const { app, query } = setup();
  expect((await app.request("/")).status).toBe(200);
  await app.request("/" + id, { method: "DELETE" });
  for (const [sql, values] of query.mock.calls) {
    expect(sql).toContain("not like");
    expect(values).toContain("provider-%");
    expect(sql).not.toMatch(/"terms"|"external_account"|"version"/);
  }
});

it.each([
  "provider-connection",
  "provider-connection-history",
  "provider-owner",
  "provider-assignment",
  "provider-default",
])("rejects a generic write to %s", async (variant) => {
  const { service, query } = setup();
  await expect(
    service.create({ data: { variant, subjectId, identityId } }),
  ).rejects.toThrow("Permission error.");
  await expect(service.update({ id, data: { variant } })).rejects.toThrow(
    "Permission error.",
  );
  expect(query).not.toHaveBeenCalled();
});

it.each([
  { variant: "provider-connection-history", execution: [], transaction: [] },
  { variant: "provider-connection", execution: [[id]], transaction: [] },
  { variant: "provider-connection", execution: [], transaction: [[id]] },
])(
  "retains a historical or referenced provider connection",
  async ({ variant, execution, transaction }) => {
    const { app, query, lock } = setup();
    query
      .mockResolvedValueOnce({ rows: [[id, subjectId, identityId]] })
      .mockResolvedValueOnce({ rows: [[id, variant, subjectId, identityId]] })
      .mockResolvedValueOnce({ rows: execution })
      .mockResolvedValueOnce({ rows: transaction });
    const response = await app.request("/admin-records/" + id, {
      method: "DELETE",
    });
    expect(response.status).toBe(409);
    expect(lock).toHaveBeenCalledWith(subjectId, expect.any(Function));
    expect(query.mock.calls.map(([sql]) => sql)).not.toContainEqual(
      expect.stringMatching(/^delete/),
    );
  },
);

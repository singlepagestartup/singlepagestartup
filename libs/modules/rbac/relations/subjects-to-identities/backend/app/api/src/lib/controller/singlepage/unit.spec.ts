/**
 * BDD Suite: identity administration.
 * Given a provider connection,
 * When an administrator reads or edits the link,
 * Then only public identifiers and permitted fields are accepted.
 */
import { Hono } from "hono";
import { drizzle } from "drizzle-orm/pg-proxy";
import {
  ParseQueryMiddleware,
  configureRecordAccess,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import { route } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Controller } from "../";
import { Configuration } from "../../configuration";
import { Repository } from "../../repository";
import { Service } from "../../service";

const id = "00000000-0000-4000-8000-000000000448";
const subjectId = "00000000-0000-4000-8000-000000000449";
const identityId = "00000000-0000-4000-8000-000000000450";
const time = "2026-01-01T00:00:00.000Z";
const association = [
  id,
  "2026-01-01 00:00:00",
  "2026-01-01 00:00:00",
  "provider-connection",
  0,
  null,
  subjectId,
  identityId,
];

function setup(rows: (string | number | null)[][] = []) {
  const query = jest.fn(async (_sql: string, _params: unknown[]) => ({ rows }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  registerRecordRoute(route, repository.configuration.repository);
  configureRecordAccess({
    visibility: async () => () => undefined,
    create: jest.fn(),
    remove: jest.fn(),
  });
  const service = new Service(repository);
  const controller = new Controller(service);
  const app = new Hono();
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes)
    app.on(method, path, handler);
  return { app, query, service };
}

it.each([
  ["subjectId", subjectId],
  ["identityId", identityId],
])("returns only collection metadata for %s", async (column, value) => {
  const { app } = setup([association]);
  const params = new URLSearchParams({
    "filters[and]": JSON.stringify([{ column, method: "eq", value }]),
    "orderBy[and]": JSON.stringify([{ column: "id", method: "desc" }]),
    limit: "10",
    offset: "5",
  });
  const response = await app.request("/?" + params);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    metadataOnly: true,
    data: [{ id, createdAt: time, updatedAt: time, orderIndex: 0 }],
  });
});

it.each(["ownerId", "storeId", "terms", "externalAccount", "version"])(
  "rejects filters on %s",
  async (column) => {
    const { app, query } = setup();
    const params = new URLSearchParams({
      "filters[and]": JSON.stringify([{ column, method: "eq", value: id }]),
    });
    const response = await app.request("/?" + params);
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  },
);

it.each([
  "provider-connection",
  "provider-connection-history",
  "provider-owner",
  "provider-assignment",
  "provider-default",
])("rejects a generic write to %s", async (variant) => {
  const { service, query } = setup();
  await expect(
    service.records().create({ data: { variant, subjectId, identityId } }),
  ).rejects.toThrow("Permission error.");
  await expect(
    service.records().update({ id, data: { variant } }),
  ).rejects.toThrow("Permission error.");
  expect(query).not.toHaveBeenCalled();
});

it("returns the standard association shape on an authorized detail read", async () => {
  const { app } = setup([association]);
  const response = await app.request("/" + id);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual({
    data: {
      id,
      createdAt: time,
      updatedAt: time,
      variant: "provider-connection",
      orderIndex: 0,
      className: null,
      subjectId,
      identityId,
    },
  });
});

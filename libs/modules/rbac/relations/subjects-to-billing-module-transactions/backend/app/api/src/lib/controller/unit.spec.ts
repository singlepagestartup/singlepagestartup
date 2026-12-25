import { Hono } from "hono";
import { drizzle } from "drizzle-orm/pg-proxy";
import {
  configureRecordAccess,
  createAppAssembly,
  ParseQueryMiddleware,
  registerRecordRoute,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { route } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Configuration } from "../configuration";
import { Controller } from "./index";
import { Repository } from "../repository";
import { Service } from "../service";

const subjectId = "00000000-0000-4000-8000-000000000448";

function setup(...pages: unknown[][][]) {
  const query = jest.fn(async (_sql: string, _values: unknown[]) => ({
    rows: pages.shift() ?? [],
  }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      visibility: async () => () => undefined,
      create: jest.fn(),
      remove: jest.fn(),
    },
    assembly,
  );
  const service = new Service(repository).withAppAssembly(assembly);
  registerRecordRoute(route, repository.configuration.repository);
  const controller = new Controller(service);
  const app = new Hono();
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }
  return { app, query, db: repository.db };
}

it("returns the stored public association when opening a transaction without a task", async () => {
  const id = "00000000-0000-4000-8000-000000000450";
  const transactionId = "00000000-0000-4000-8000-000000000452";
  const date = "2026-11-28 09:00:00+00";
  const { app, query } = setup([
    [id, "account", transactionId, date, date, subjectId],
  ]);
  const response = await app.request(`/${id}`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: {
      id,
      transactionId,
      subjectId,
      variant: "account",
      createdAt: "2026-11-28T09:00:00.000Z",
      updatedAt: "2026-11-28T09:00:00.000Z",
    },
  });
  expect(query).toHaveBeenCalledTimes(1);
});

it.each([
  { method: "POST", path: "/", status: 201, reads: 0 },
  {
    method: "PATCH",
    path: "/00000000-0000-4000-8000-000000000450",
    status: 200,
    reads: 1,
  },
  {
    method: "DELETE",
    path: "/00000000-0000-4000-8000-000000000450",
    status: 200,
    reads: 1,
  },
  { method: "POST", path: "/find-or-create", status: 200, reads: 0 },
])(
  "returns the stored public association after $method $path without privileged context",
  async ({ method, path, status, reads }) => {
    const id = "00000000-0000-4000-8000-000000000450";
    const transactionId = "00000000-0000-4000-8000-000000000452";
    const date = "2026-11-28 09:00:00+00";
    const stored = [id, "account", transactionId, date, date, subjectId];
    const { app, db } = setup(
      ...Array.from({ length: reads }, () => [stored]),
      // Creating or reassigning a relation locks both active endpoints.
      ...(path === "/" || method === "PATCH"
        ? [[[subjectId]], [[transactionId]]]
        : []),
      [stored],
    );
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({ transactionId, subjectId, variant: "account" }),
    );
    const response = await withConsistencyDatabase(db, async () =>
      app.request(path, {
        method,
        ...(method === "DELETE" ? {} : { body }),
      }),
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({
      data: {
        id,
        transactionId,
        subjectId,
        variant: "account",
        createdAt: "2026-11-28T09:00:00.000Z",
        updatedAt: "2026-11-28T09:00:00.000Z",
      },
    });
  },
);

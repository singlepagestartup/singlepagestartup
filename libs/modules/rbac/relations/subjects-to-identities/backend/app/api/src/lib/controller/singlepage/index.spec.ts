import { Hono } from "hono";
import { getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import { ParseQueryMiddleware } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Controller } from "../";
import { Configuration } from "../../configuration";
import { Repository } from "../../repository";
import { Service } from "../../service";

const id = "00000000-0000-4000-8000-000000000448";
const subjectId = "00000000-0000-4000-8000-000000000449";
const identityId = "00000000-0000-4000-8000-000000000450";
const storeId = "00000000-0000-4000-8000-000000000451";
const ownerId = "00000000-0000-4000-8000-000000000452";
const providerVariants = [
  "provider-connection",
  "provider-default",
  "provider-assignment",
];

function setup(rows: (string | null)[][] = []) {
  const query = jest.fn(async (_sql: string, _params: unknown[]) => ({ rows }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  const controller = new Controller(new Service(repository));
  const app = new Hono();

  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }

  return { app, query, controller, repository };
}

it.each([
  { column: "subjectId", value: subjectId },
  { column: "identityId", value: identityId },
  { column: "storeId", value: storeId },
  { column: "ownerId", value: ownerId },
])(
  "returns the association projection filtered by $column",
  async ({ column, value }) => {
    const { app, query } = setup([
      [id, "provider-connection", subjectId, identityId, storeId, ownerId],
    ]);
    const params = new URLSearchParams({
      "filters[and]": JSON.stringify([
        { column, method: "eq", value },
        { column: "variant", method: "inArray", value: providerVariants },
      ]),
      "orderBy[and]": JSON.stringify([{ column: "id", method: "desc" }]),
      offset: "5",
      limit: "10",
    });

    const response = await app.request("/admin-records?" + params);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: [
        {
          id,
          variant: "provider-connection",
          subjectId,
          identityId,
          storeId,
          ownerId,
        },
      ],
    });

    const [sql, values] = query.mock.calls[0];
    expect(sql.split(" from ")[0]).toBe(
      'select "id", "variant", "st_id", "iy_id", "store_id", "owner_id"',
    );
    expect(sql).toContain('"variant" in ($2, $3, $4)');
    expect(sql).toContain(
      `order by "${getTableName(Table)}"."id" desc limit $5 offset $6`,
    );
    expect(values).toEqual([value, ...providerVariants, 10, 5]);
  },
);

it("uses the same page for Subject and Owner matches within the variant filter", async () => {
  const { app, query } = setup([
    [id, "provider-connection", subjectId, identityId, storeId, ownerId],
  ]);
  const params = new URLSearchParams({
    "filters[and][0][column]": "variant",
    "filters[and][0][method]": "ilike",
    "filters[and][0][value]": "provider",
    "filters[or][0][column]": "subjectId",
    "filters[or][0][method]": "eq",
    "filters[or][0][value]": ownerId,
    "filters[or][1][column]": "ownerId",
    "filters[or][1][method]": "eq",
    "filters[or][1][value]": ownerId,
    offset: "5",
    limit: "11",
  });

  const response = await app.request("/admin-records?" + params);

  expect(response.status).toBe(200);
  expect((await response.json()).data).toEqual([
    {
      id,
      variant: "provider-connection",
      subjectId,
      identityId,
      storeId,
      ownerId,
    },
  ]);
  const [sql, values] = query.mock.calls[0];
  expect(sql).toMatch(
    /where \(CAST\([^)]*\) ilike \$1 and \(.*"st_id" = \$2 or .*"owner_id" = \$3\)\)/,
  );
  expect(sql).toContain("limit $4 offset $5");
  expect(values).toEqual(["%provider%", ownerId, ownerId, 11, 5]);
});

it.each([
  [
    "filters[and]",
    { column: "externalAccount", method: "eq", value: "hidden" },
  ],
  ["filters[or]", { column: "version", method: "eq", value: id }],
  ["orderBy[and]", { column: "terms", method: "asc" }],
])("rejects access to an excluded column through %s", async (key, input) => {
  const { app, query } = setup();
  const params = new URLSearchParams({ [key]: JSON.stringify([input]) });
  const response = await app.request("/admin-records?" + params);

  expect(response.status).toBe(400);
  expect(query).not.toHaveBeenCalled();
});

it("keeps provider rows out of ordinary reads and adds only a GET route", async () => {
  const { app, controller, query } = setup();
  const response = await app.request("/");

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ data: [] });
  const [sql, values] = query.mock.calls[0];
  expect(sql).toContain('"variant" not in ($1, $2, $3)');
  expect(values).toEqual(providerVariants);
  expect(
    controller.httpRoutes
      .filter(({ path }) => path === "/admin-records")
      .map(({ method }) => method),
  ).toEqual(["GET"]);
});

it.each([{ rows: [[id]] }, { rows: [] }])(
  "uses a single conditional update for an edited provider grant ($rows)",
  async ({ rows }) => {
    const { query, repository } = setup(rows);
    const assignment = {
      storeId,
      subjectId: null,
      executorId: subjectId,
      identityId,
      capability: "text",
      model: "openai/model",
      terms: {},
    };
    const result = await repository.setProviderAssignment(assignment, {
      id,
      identityId,
    });

    expect(result).toEqual(rows.length ? { ...assignment, id } : undefined);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toMatch(
      /^update .* where .*"id" = \$\d+ and .*"store_id" = \$\d+ and .*"variant" = \$\d+ and .*"iy_id" = \$\d+ and .*"st_id" = \$\d+ and .*"capability" = \$\d+\) returning "id"$/,
    );
    expect(params.slice(-6)).toEqual([
      id,
      storeId,
      "provider-default",
      identityId,
      subjectId,
      "text",
    ]);
  },
);

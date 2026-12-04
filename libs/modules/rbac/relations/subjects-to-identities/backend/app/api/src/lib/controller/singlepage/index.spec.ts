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
  "provider-owner",
  "provider-default",
  "provider-assignment",
];

const scopeVariants = ["scope", "provider-owner", "provider-connection"];

function setup(rows: (string | null)[][] = []) {
  const query = jest.fn(async (_sql: string, _params: unknown[]) => ({ rows }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  const storeLock = jest
    .spyOn(repository, "withProviderStoreLock")
    .mockImplementation(async (_storeId, run) => run());
  const controller = new Controller(new Service(repository));
  const app = new Hono();

  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }

  return { app, query, controller, repository, storeLock };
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
    expect(sql.split(" from ")[0]).not.toMatch(
      /terms|external_account|version/,
    );
    expect(sql).toContain('"sps_rc_identity_assignment_store"');
    expect(sql).toContain('"variant" in (');
    expect(sql).toContain(`order by "${getTableName(Table)}"."id" desc limit`);
    expect(values).toEqual([
      ...scopeVariants,
      value,
      ...providerVariants,
      10,
      5,
    ]);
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
    /where \(CAST.*ilike \$\d+ and \(.*"st_id" = \$\d+ or .*"st_id" = \$\d+\)\)/,
  );
  expect(values).toEqual([
    ...scopeVariants,
    "%provider%",
    ownerId,
    ownerId,
    11,
    5,
  ]);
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

it("keeps provider rows out of ordinary reads", async () => {
  const { app, controller, query } = setup();
  const response = await app.request("/");

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ data: [] });
  const [sql, values] = query.mock.calls[0];
  expect(sql).toContain('"variant" not in ($1, $2, $3, $4)');
  expect(values).toEqual(providerVariants);
  expect(
    controller.httpRoutes
      .filter(({ path }) => path === "/admin-records")
      .map(({ method }) => method),
  ).toEqual(["GET"]);
});

it.each(providerVariants)(
  "physically deletes only the selected %s relation and returns its projection",
  async (variant) => {
    const { app, query, storeLock } = setup();
    const rows = [[id, variant, subjectId, identityId, storeId, ownerId]];
    query.mockResolvedValueOnce({ rows });
    if (variant === "provider-connection") {
      query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });
    }
    query.mockResolvedValueOnce({ rows });

    const response = await app.request(`/admin-records/${id}`, {
      method: "DELETE",
    });

    expect(storeLock).toHaveBeenCalledWith(storeId, expect.any(Function));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: { id, variant, subjectId, identityId, storeId, ownerId },
    });
    const deletes = query.mock.calls
      .filter(([statement]) => statement.startsWith("delete"))
      .map(([statement, values]) => [statement, values]);
    expect(deletes[0]).toEqual([
      expect.stringMatching(
        /^delete from .* where .*"id" = \$1 and .*"variant" in /,
      ),
      [id, ...providerVariants],
    ]);
    if (variant === "provider-connection") {
      expect(deletes.slice(1)).toEqual([
        [
          expect.stringContaining('"iy_id" = $1'),
          [identityId, "provider-owner"],
        ],
      ]);
    } else {
      expect(deletes).toHaveLength(1);
    }
  },
);

it.each([
  {
    aliases: [[id]],
    executions: [],
    message: "Delete this connection's provider assignments and defaults first",
  },
  {
    aliases: [],
    executions: [[id]],
    message: "Resolve this connection's pending funded executions first",
  },
])(
  "blocks deletion for actual dependencies: $message",
  async ({ aliases, executions, message }) => {
    const { app, query, storeLock } = setup();
    query
      .mockResolvedValueOnce({
        rows: [
          [id, "provider-connection", subjectId, identityId, storeId, ownerId],
        ],
      })
      .mockResolvedValueOnce({ rows: aliases })
      .mockResolvedValueOnce({ rows: executions });

    const response = await app.request(`/admin-records/${id}`, {
      method: "DELETE",
    });
    expect(response.status).toBe(409);
    expect(await response.text()).toContain(message);
    expect(storeLock).toHaveBeenCalledWith(storeId, expect.any(Function));
    expect(query.mock.calls[1][1]).toEqual([
      ...scopeVariants,
      storeId,
      identityId,
      "provider-default",
      "provider-assignment",
      1,
    ]);
    if (executions.length) {
      expect(query.mock.calls[2][1]).toEqual([
        id,
        "identity",
        "0",
        "reserved",
        "dispatching",
        "unknown",
        "received",
        1,
      ]);
    }
    expect(query.mock.calls.map(([statement]) => statement)).not.toContainEqual(
      expect.stringMatching(/^delete/),
    );
  },
);

it("does not find login rows at the provider delete route", async () => {
  const { app, query, storeLock } = setup();
  const response = await app.request(`/admin-records/${id}`, {
    method: "DELETE",
  });

  expect(response.status).toBe(404);
  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][1]).toEqual([
    ...scopeVariants,
    id,
    ...providerVariants,
  ]);
  expect(storeLock).not.toHaveBeenCalled();
});

it("keeps provider rows out of the generic delete route", async () => {
  const { app, query } = setup();
  await app.request(`/${id}`, { method: "DELETE" });

  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][0]).toContain('"variant" not in ($1, $2, $3, $4)');
  expect(query.mock.calls[0][1]).toEqual([...providerVariants, id]);
});

it("maps a foreign key violation to a conflict without leaking driver data", async () => {
  const { app, query } = setup();
  query
    .mockResolvedValueOnce({
      rows: [[id, "provider-assignment", subjectId, identityId, storeId, null]],
    })
    .mockRejectedValueOnce(
      Object.assign(new Error("Hidden database details"), { code: "23503" }),
    );

  const response = await app.request(`/admin-records/${id}`, {
    method: "DELETE",
  });

  expect(response.status).toBe(409);
  expect(await response.text()).toBe(
    "Conflict error. The operation conflicts with a related record",
  );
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
    expect(sql).toContain('"sps_rc_identity_assignment_store"');
    expect(sql).toContain('"iy_id" in (select');
    expect(params.slice(-(6 + scopeVariants.length))).toEqual([
      id,
      ...scopeVariants,
      storeId,
      "provider-default",
      identityId,
      subjectId,
      "text",
    ]);
  },
);

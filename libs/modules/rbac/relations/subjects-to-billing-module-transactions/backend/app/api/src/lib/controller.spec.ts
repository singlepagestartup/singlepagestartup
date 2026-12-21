import { Hono } from "hono";
import { drizzle } from "drizzle-orm/pg-proxy";
import { ParseQueryMiddleware } from "@sps/shared-backend-api";
import { Configuration } from "./configuration";
import { Controller } from "./controller";
import { Repository } from "./repository";
import { Service } from "./service";

const subjectId = "00000000-0000-4000-8000-000000000448";

function setup(...pages: unknown[][][]) {
  const query = jest.fn(async (_sql: string, _values: unknown[]) => ({
    rows: pages.shift() ?? [],
  }));
  const repository = new Repository(new Configuration());
  repository.db = drizzle(query) as unknown as Repository["db"];
  const controller = new Controller(new Service(repository));
  const app = new Hono();
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }
  return { app, query };
}

it("filters the source page by related subject for every variant", async () => {
  const { app, query } = setup();
  const params = new URLSearchParams({
    "filters[and]": JSON.stringify([
      { column: "subjectId", method: "eq", value: subjectId },
    ]),
    offset: "5",
    limit: "11",
  });

  const response = await app.request("/?" + params);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: [] });
  const [sql, values] = query.mock.calls[0];
  expect(sql).toMatch(/where .*"subject_id" = \$1/);
  expect(sql).toContain("limit $2 offset $3");
  expect(values).toEqual([subjectId, 11, 5]);
});

it("keeps a transaction without a CRM task on the same admin page as work", async () => {
  const first = "00000000-0000-4000-8000-000000000449";
  const second = "00000000-0000-4000-8000-000000000450";
  const workTransaction = "00000000-0000-4000-8000-000000000451";
  const accountTransaction = "00000000-0000-4000-8000-000000000452";
  const storeId = "00000000-0000-4000-8000-000000000453";
  const recipientId = "00000000-0000-4000-8000-000000000454";
  const date = "2026-11-28 09:00:00+00";
  const { app, query } = setup(
    [
      [
        first,
        "work",
        workTransaction,
        date,
        date,
        subjectId,
        "work-key",
        null,
        null,
      ],
      [
        second,
        "account",
        accountTransaction,
        date,
        date,
        subjectId,
        "posting-key",
        null,
        null,
      ],
    ],
    [
      [workTransaction, storeId, subjectId, recipientId, null],
      [accountTransaction, null, null, recipientId, null],
    ],
  );
  const params = new URLSearchParams({
    "filters[and]": JSON.stringify([
      { column: "subjectId", method: "eq", value: subjectId },
    ]),
    limit: "11",
  });

  const response = await app.request("/?" + params);

  expect(response.status).toBe(200);
  const dates = {
    createdAt: "2026-11-28T09:00:00.000Z",
    updatedAt: "2026-11-28T09:00:00.000Z",
  };
  expect(await response.json()).toEqual({
    data: [
      {
        ...dates,
        id: first,
        variant: "work",
        transactionId: workTransaction,
        subjectId,
        storeId,
        senderId: subjectId,
        recipientId,
        advanceRecipientId: null,
      },
      {
        ...dates,
        id: second,
        variant: "account",
        transactionId: accountTransaction,
        subjectId,
        storeId: null,
        senderId: null,
        recipientId,
        advanceRecipientId: null,
      },
    ],
  });

  const [sql, values] = query.mock.calls[1];
  expect(sql).toContain("left join lateral");
  expect(sql).toContain('"sps_rc_execution_transaction"');
  expect(sql).toContain('from "sps_bg_transaction_wallet"');
  expect(values.slice(-2)).toEqual([workTransaction, accountTransaction]);
});

it("returns the participants of the exact association when opening a transaction without a task", async () => {
  const id = "00000000-0000-4000-8000-000000000450";
  const transactionId = "00000000-0000-4000-8000-000000000452";
  const recipientId = "00000000-0000-4000-8000-000000000454";
  const date = "2026-11-28 09:00:00+00";
  const { app } = setup(
    [
      [
        id,
        "account",
        transactionId,
        date,
        date,
        subjectId,
        "posting-key",
        null,
        null,
      ],
    ],
    [[transactionId, null, null, recipientId, null]],
  );
  const response = await app.request(`/${id}`);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    data: {
      id,
      transactionId,
      subjectId,
      storeId: null,
      senderId: null,
      recipientId,
      advanceRecipientId: null,
    },
  });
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
  "returns the projected association after $method $path without privileged context",
  async ({ method, path, status, reads }) => {
    const id = "00000000-0000-4000-8000-000000000450";
    const transactionId = "00000000-0000-4000-8000-000000000452";
    const recipientId = "00000000-0000-4000-8000-000000000454";
    const date = "2026-11-28 09:00:00+00";
    const stored = [
      id,
      "account",
      transactionId,
      date,
      date,
      subjectId,
      "posting-key",
      null,
      null,
    ];
    const { app } = setup(
      ...Array.from({ length: reads + 1 }, () => [stored]),
      [[transactionId, null, null, recipientId, null]],
    );
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({ transactionId, subjectId, variant: "account" }),
    );
    const response = await app.request(path, {
      method,
      ...(method === "DELETE" ? {} : { body }),
    });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({
      data: {
        id,
        transactionId,
        subjectId,
        variant: "account",
        createdAt: "2026-11-28T09:00:00.000Z",
        updatedAt: "2026-11-28T09:00:00.000Z",
        storeId: null,
        senderId: null,
        recipientId,
        advanceRecipientId: null,
      },
    });
  },
);

it("rejects a grouped filter on a work receipt field outside the projection", async () => {
  const { app, query } = setup();
  const params = new URLSearchParams({
    "filters[or]": JSON.stringify([
      { column: "operationKey", method: "eq", value: subjectId },
    ]),
  });

  const response = await app.request("/?" + params);

  expect(response.status).toBe(400);
  expect(query).not.toHaveBeenCalled();
});

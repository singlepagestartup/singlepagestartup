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

it("filters by actor or settlement provider on the source page of receipts", async () => {
  const { app, query } = setup();
  const params = new URLSearchParams({
    "filters[or]": JSON.stringify([
      { column: "actorId", method: "eq", value: subjectId },
      { column: "settlementProviderSubjectId", method: "eq", value: subjectId },
    ]),
    offset: "5",
    limit: "11",
  });

  const response = await app.request("/admin-records?" + params);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: [] });
  const [sql, values] = query.mock.calls[0];
  expect(sql).toMatch(
    /where \(.*"actor_id" = \$1 or .*"settlement_provider_subject_id" = \$2\)/,
  );
  expect(sql).toContain("limit $3 offset $4");
  expect(values).toEqual([subjectId, subjectId, 11, 5]);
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
        null,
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
        null,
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
    "filters[or]": JSON.stringify([
      { column: "actorId", method: "eq", value: subjectId },
      { column: "settlementProviderSubjectId", method: "eq", value: subjectId },
    ]),
    limit: "11",
  });

  const response = await app.request("/admin-records?" + params);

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
        actorId: subjectId,
        settlementProviderSubjectId: null,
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
        actorId: subjectId,
        settlementProviderSubjectId: null,
        storeId: null,
        senderId: null,
        recipientId,
        advanceRecipientId: null,
      },
    ],
  });

  const [sql, values] = query.mock.calls[1];
  expect(sql).toContain('left join "sps_cm_task_transaction"');
  expect(sql).toContain('left join "sps_bg_transaction_wallet"');
  expect(values).toEqual([
    "work",
    "primary",
    workTransaction,
    accountTransaction,
  ]);
});

it("rejects a grouped filter on a work receipt field outside the projection", async () => {
  const { app, query } = setup();
  const params = new URLSearchParams({
    "filters[or]": JSON.stringify([
      { column: "operationKey", method: "eq", value: subjectId },
    ]),
  });

  const response = await app.request("/admin-records?" + params);

  expect(response.status).toBe(400);
  expect(query).not.toHaveBeenCalled();
});

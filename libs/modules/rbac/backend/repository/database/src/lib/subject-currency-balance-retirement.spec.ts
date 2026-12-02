import type postgres from "postgres";
import { retireSubjectCurrencyBalances } from "./subject-currency-balance-retirement";

interface IScenario {
  active: boolean;
  archived: boolean;
  collision?: boolean;
}

function fixture({ active, archived, collision = false }: IScenario) {
  const queries: { statement: string; values: unknown[] }[] = [];
  const tx = (parts: TemplateStringsArray | string, ...values: unknown[]) => {
    if (typeof parts === "string") {
      return parts;
    }
    const statement = parts.join("$").replace(/\s+/g, " ").trim();
    queries.push({ statement, values });

    if (statement.includes("AS active")) {
      return [{ active, archived }];
    }
    if (statement.startsWith("INSERT INTO public.sps_bg_wallet_currency")) {
      if (collision) {
        throw new Error("duplicate key value");
      }
    }
    if (statement.includes("FROM pg_catalog.pg_constraint")) {
      return [{ conname: "historical_balance_subject_fk" }];
    }
    if (statement.startsWith("DELETE FROM sps_consistency.resource")) {
      return [{ resource: values[0] }];
    }
    return [];
  };

  const db = {
    begin: (run: (transaction: typeof tx) => Promise<void>) => run(tx),
  } as unknown as postgres.Sql;

  return { db, queries };
}

it.each([
  { active: false, archived: false },
  { active: false, archived: true },
])('retires the API view without posting balances for "%j"', async (state) => {
  const { db, queries } = fixture(state);

  await retireSubjectCurrencyBalances(db);

  expect(queries).toContainEqual({
    statement:
      "DELETE FROM public.sps_rc_permission WHERE type = 'HTTP' AND (path = $ OR path LIKE $)",
    values: [
      "/api/rbac/subjects-to-billing-module-currencies",
      "/api/rbac/subjects-to-billing-module-currencies/%",
    ],
  });
  const statements = queries.map(({ statement }) => statement);
  expect(statements.join(" ")).not.toMatch(
    /(?:INSERT|UPDATE|DELETE).*public\.sps_bg_wallet_currency/,
  );
  expect(statements).toContain(
    "DROP VIEW IF EXISTS public.sps_rc_subject_wallet_balance",
  );
  expect(statements).toContain(
    "DROP FUNCTION IF EXISTS public.sps_rc_write_subject_wallet_balance()",
  );
  expect(statements.join(" ")).not.toContain(
    "DROP FUNCTION IF EXISTS public.sps_rc_default_billing_wallet",
  );
  expect(
    queries
      .filter(({ statement }) =>
        statement.includes("DELETE FROM sps_consistency.resource"),
      )
      .map(({ values }) => values),
  ).toEqual([
    ["public.sps_rc_ss_to_bg_me_cs_vvd"],
    ["public.sps_rc_subject_wallet_balance"],
  ]);
});

it("copies a pre-wallet balance at its original ID before archiving the source", async () => {
  const { db, queries } = fixture({ active: true, archived: false });

  await retireSubjectCurrencyBalances(db);

  const statements = queries.map(({ statement }) => statement);
  const copy = statements.findIndex((statement) =>
    statement.startsWith("INSERT INTO public.sps_bg_wallet_currency"),
  );
  expect(statements[copy]).toContain(
    "SELECT id, created_at, updated_at, variant",
  );
  expect(statements[copy]).toContain(
    "public.sps_rc_default_billing_wallet(st_id), bg_me_cy_id, amount::numeric",
  );
  expect(statements[copy]).not.toContain("ON CONFLICT");
  expect(statements[copy + 1]).toBe(
    "ALTER TABLE public.sps_rc_ss_to_bg_me_cs_vvd RENAME TO sps_rc_ss_to_bg_me_cs_vvd_legacy",
  );
  expect(queries).toContainEqual({
    statement:
      "ALTER TABLE public.sps_rc_ss_to_bg_me_cs_vvd_legacy DROP CONSTRAINT $",
    values: ["historical_balance_subject_fk"],
  });
});

it("leaves both the source and the view in place if a wallet balance ID already exists", async () => {
  const { db, queries } = fixture({
    active: true,
    archived: false,
    collision: true,
  });

  await expect(retireSubjectCurrencyBalances(db)).rejects.toThrow(
    "duplicate key",
  );
  expect(queries.map(({ statement }) => statement).join(" ")).not.toMatch(
    /RENAME TO|DROP VIEW|DELETE FROM sps_consistency.resource/,
  );
});

it("rejects an ambiguous upgrade containing both active and archived sources", async () => {
  const { db, queries } = fixture({ active: true, archived: true });

  await expect(retireSubjectCurrencyBalances(db)).rejects.toThrow("both exist");
  expect(queries).toHaveLength(2);
});

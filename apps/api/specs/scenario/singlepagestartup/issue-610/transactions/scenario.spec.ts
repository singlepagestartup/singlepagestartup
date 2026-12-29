/**
 * BDD Scenario: personal plans and statement imports.
 * Given an expense planned for December 10 and a smaller debit on December 12
 * When the customer closes the plan, splits the debit or confirms a posted transfer
 * Then the statement counts each debit once, without changing either participant's wallet.
 */
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { walletSessions } from "../../../test-utils/wallet-session";
import type {
  ITransactionPage,
  ITransactionResult,
  IAccountWallet,
} from "@sps/rbac/models/subject/sdk/model";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function setup() {
  const { session, subject, api } = await walletSessions();
  const actor = await session(),
    other = await session();
  const { billing } = subject.modules;
  const [usd, rub] = await Promise.all(
    ["usd", "rub"].map(
      async (slug) =>
        (
          await billing.currency.find({
            params: {
              filters: { and: [{ column: "slug", method: "eq", value: slug }] },
            },
          })
        )[0].id,
    ),
  );
  const path = actor.path + "/billing-module/transactions";
  const terms = {
    direction: "expense",
    amount: "100",
    purpose: "Travel",
    eventAt: "2026-12-10T09:30:00.000Z",
    currencyId: usd,
  };
  const debit = { ...terms, amount: "60", eventAt: "2026-12-12T09:30:00.000Z" };
  const command = async (url: string, body: object = {}) =>
    (
      await actor.read<ITransactionResult>(path + url, "POST", {
        key: randomUUID(),
        ...body,
      })
    ).transactionId;
  const read = (query = "") => actor.read<ITransactionPage>(path + query);
  const item = async (id: string) =>
    (await read()).items.find((row) => row.id === id);
  const fail = async (url: string, body: object, status: number) =>
    expect(
      (await actor.request(path + url, "POST", { key: randomUUID(), ...body }))
        .status,
    ).toBe(status);
  return {
    session,
    actor,
    other,
    api,
    subject,
    billing,
    usd,
    rub,
    path,
    terms,
    debit,
    command,
    read,
    item,
    fail,
  };
}
function scenario(
  title: string,
  run: (fixture: Awaited<ReturnType<typeof setup>>) => Promise<void>,
) {
  it(title, async () => {
    const rollback = new Error("Discard only this statement");
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await run(await setup());
      throw rollback;
    }).catch((error) => {
      if (error !== rollback) throw error;
    });
  });
}
scenario(
  "closes with a favourable variance, keeps the day and excludes strangers before counting",
  async ({
    actor,
    other,
    api,
    path,
    terms,
    debit,
    command,
    read,
    item,
    fail,
    billing,
    subject,
  }) => {
    const planId = await command("/plans", terms);
    await fail("/plans/" + planId + "/complete", {}, 409);
    const fact = {
      ...debit,
      key: randomUUID(),
      allocations: [{ planId, amount: "60", complete: true }],
    };
    const id = await command("/facts", fact);
    expect(await command("/facts", fact)).toBe(id);
    await fail("/facts", { ...fact, amount: "65" }, 409);
    expect(await item(planId)).toMatchObject({
      ...terms,
      state: "done",
      variance: "40",
      delayDays: 2,
      remaining: "0",
    });
    expect(await item(id)).toMatchObject({
      ...debit,
      state: "recorded",
      signedAmount: "-60",
      available: "0",
    });
    expect(await read("?limit=1")).toMatchObject({
      count: 2,
      items: [expect.objectContaining({ id })],
      totals: [{ currencyId: terms.currencyId, actual: "-60" }],
    });
    expect((await api.request(path)).status).toBe(403);
    expect((await other.request(path)).status).toBe(401);
    const foreign = other.path + "/billing-module/transactions";
    expect(await other.read(foreign + "?limit=1")).toEqual({
      count: 0,
      items: [],
      totals: [],
    });
    expect(
      (
        await other.request(foreign + "/plans/" + planId + "/cancel", "POST", {
          key: randomUUID(),
        })
      ).status,
    ).toBe(403);
    expect((await other.request(foreign + "/facts", "POST", fact)).status).toBe(
      403,
    );
    expect(
      (
        await actor.request(path + "/plans", "POST", {
          ...terms,
          key: "payment",
          provider: "card",
        })
      ).status,
    ).toBe(400);
    await fail(
      "/plans",
      { ...terms, eventAt: "2026-02-29T09:30:00.000Z" },
      400,
    );
    await fail("/plans", { ...terms, amount: "0.000000001" }, 400);
    const by = (column: string, value: string) => ({
      params: { filters: { and: [{ column, method: "eq" as const, value }] } },
    });
    expect(await billing.transaction.findById({ id })).toBeFalsy();
    expect(await billing.transaction.findByIdPopulate({ id })).toBeFalsy();
    expect(await billing.transaction.findPopulate(by("id", planId))).toEqual(
      [],
    );
    expect(await billing.transaction.findByIdReceipt({ id })).toBeFalsy();
    expect(
      await billing.transactionsToCurrencies.find(by("transactionId", id)),
    ).toEqual([]);
    expect(
      await billing.transactionsToTransactions.find(
        by("targetTransactionId", planId),
      ),
    ).toEqual([]);
    expect(
      await billing.transactionsToTransactions.find(
        by("sourceTransactionId", id),
      ),
    ).toEqual([]);
    expect(
      await subject.module.subjectsToBillingModuleTransactions.find(
        by("transactionId", id),
      ),
    ).toEqual([]);
    const [link] = await billing.transactionsToTransactions.entryLinks([
      planId,
    ]);
    expect(
      await billing.transactionsToTransactions.findById({ id: link.id }),
    ).toBeFalsy();
    await expect(
      billing.transactionsToTransactions.update({
        id: link.id,
        data: { variant: "settlement" },
      }),
    ).resolves.toBeFalsy();
    await expect(
      billing.transaction.create({
        data: { ...terms, kind: "entry", state: "planned" },
      }),
    ).rejects.toThrow();
    await expect(
      billing.transactionsToTransactions.create({
        data: {
          variant: "origin",
          sourceTransactionId: id,
          targetTransactionId: planId,
        },
      }),
    ).rejects.toThrow();
    await expect(
      billing.transactionsToCurrencies.create({
        data: { transactionId: id, currencyId: terms.currencyId },
      }),
    ).rejects.toThrow();
  },
);

scenario(
  "rolls back a bad split, replaces the original fact and preserves cancelled history",
  async ({ terms, debit, command, read, item, fail, rub }) => {
    const planId = await command("/plans", terms);
    const copy = await command("/plans/" + planId + "/copies", {
      eventAt: "2027-01-10T09:30:00.000Z",
    });
    const first = { planId, amount: "40", complete: false };
    const second = { planId: copy, amount: "20", complete: false };
    await fail(
      "/facts",
      { ...debit, allocations: [first, { ...second, amount: "20.01" }] },
      409,
    );
    await fail(
      "/facts",
      { ...debit, currencyId: rub, allocations: [first] },
      400,
    );
    expect((await read()).count).toBe(2);
    expect(await item(copy)).toMatchObject({
      originId: planId,
      remaining: "100",
    });
    const fact = await command("/facts", {
      ...debit,
      allocations: [first, second],
    });
    await fail(
      "/plans/" + planId + "/fulfilments/" + fact,
      { amount: "0.01", complete: false },
      409,
    );
    expect(await item(planId)).toMatchObject({
      remaining: "60",
      state: "planned",
    });
    expect((await read()).totals[0].actual).toBe("-60");
    const corrected = await command("/facts/" + fact + "/corrections", {
      ...debit,
      amount: "50",
      allocations: [
        { planId, amount: "30" },
        { planId: copy, amount: "20" },
      ],
    });
    expect(await item(fact)).toMatchObject({
      replacedById: corrected,
      signedAmount: "0",
      amount: "60",
      allocations: expect.arrayContaining([
        { planId, amount: "40" },
        { planId: copy, amount: "20" },
      ]),
    });
    expect(await item(planId)).toMatchObject({ remaining: "70" });
    await command("/plans/" + planId + "/cancel");
    await command("/plans/" + copy + "/complete");
    expect(await item(planId)).toMatchObject({
      state: "cancelled",
      remaining: "0",
      fulfilled: "30",
    });
    expect(await item(copy)).toMatchObject({
      state: "done",
      remaining: "0",
      fulfilled: "20",
    });
    expect((await read()).totals[0].actual).toBe("-50");
  },
);

scenario(
  "checks both permissions and the signed-in user on SDK requests",
  async ({ actor, other, terms }) => {
    const host = "http://transactions.test";
    const fetch = globalThis.fetch;
    const transport = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = new URL(
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url,
        );
        if (url.origin !== host) return fetch(input, init);
        return actor.request(
          url.pathname + url.search,
          init?.method,
          init?.body ? JSON.parse(String(init.body)) : undefined,
        );
      });
    try {
      const own = { id: actor.id, host };
      const plan =
        await rbacModuleSubjectApi.billingModuleTransactionPlanCreate({
          ...own,
          data: { ...terms, direction: "expense", key: "travel" },
        });
      const page = await rbacModuleSubjectApi.billingModuleTransactionFind({
        ...own,
        params: { limit: 1, offset: 0 },
      });
      expect(page.items[0].id).toBe(plan.transactionId);
      await expect(
        rbacModuleSubjectApi.billingModuleTransactionFind({
          id: other.id,
          host,
        }),
      ).rejects.toMatchObject({ status: 401 });
      await expect(
        rbacModuleSubjectApi.billingModuleTransactionFindByIdPlanCancel({
          ...own,
          billingModuleTransactionId: randomUUID(),
          data: { key: "missing" },
        }),
      ).rejects.toMatchObject({ status: 403 });
    } finally {
      transport.mockRestore();
    }
  },
);

scenario(
  "cancels the outstanding amount without losing the bill and keeps currencies separate",
  async ({ terms, debit, command, read, item, rub }) => {
    const planId = await command("/plans", terms);
    await command("/facts", {
      ...debit,
      allocations: [{ planId, amount: "60", complete: false }],
    });
    await command("/plans/" + planId + "/cancel");
    expect(await item(planId)).toMatchObject({
      remaining: "0",
      state: "cancelled",
      fulfilled: "60",
    });
    await command("/facts", {
      ...debit,
      currencyId: rub,
      amount: "1.23",
      direction: "income",
    });
    expect((await read()).totals).toEqual(
      expect.arrayContaining([
        { currencyId: terms.currencyId, actual: "-60" },
        { currencyId: rub, actual: "1.23" },
      ]),
    );
  },
);

scenario(
  "uses a posted debit once, keeps the counterparty receipt private and distinguishes equal payments",
  async ({
    actor,
    other,
    billing,
    usd,
    command,
    terms,
    debit,
    read,
    item,
    fail,
  }) => {
    const open = async (user: typeof actor) =>
      (
        await user.read<IAccountWallet>(user.wallets, "POST", {
          title: "Transactions",
          currencyIds: [usd],
        })
      ).id;
    const sender = await open(actor),
      recipient = await open(other);
    await billing.walletsToCurrencies.applyDelta(sender, usd, "200");
    const pay = async (amount: string) =>
      (
        await billing.transaction.postWalletOperation({
          senderWalletId: sender,
          recipientWalletId: recipient,
          currencyId: usd,
          amount,
          purpose: "transfer",
          operationType: "transfer",
          operationKey: randomUUID(),
          charges: [],
          movements: [
            {
              fromWalletId: sender,
              toWalletId: recipient,
              currencyId: usd,
              amount,
            },
          ],
        })
      ).id;
    const posted = await pay("40"),
      duplicate = await pay("40"),
      statement = await pay("60");
    const before = async () =>
      Promise.all([
        billing.transaction.findByIdReceipt({ id: posted }),
        billing.transaction.listWalletOperations([sender]),
        billing.transaction.listWalletOperations([recipient]),
        billing.transaction.findByIdPopulate({ id: posted }),
        billing.transaction.findPopulate({
          params: {
            filters: {
              and: [{ column: "id", method: "eq", value: statement }],
            },
          },
        }),
        actor.read(actor.wallets + "/" + sender),
        other.read(other.wallets + "/" + recipient),
      ]);
    const snapshot = await before();
    const available = await billing.transaction.availableBalance(sender, usd);
    const invoiceCount = await billing.invoice.count();
    const intentCount = await billing.paymentIntent.count();
    const planId = await command("/plans", terms);
    const fact = await command("/facts", {
      ...debit,
      allocations: [{ planId, amount: "60", complete: false }],
    });
    expect(await item(planId)).toMatchObject({
      remaining: "40",
      state: "planned",
    });
    const path = "/plans/" + planId + "/fulfilments/";
    const part = { key: randomUUID(), amount: "40", complete: true };
    await fail(path + randomUUID(), part, 403);
    await command(path + posted, part);
    await command(path + posted, part);
    expect(await item(planId)).toMatchObject({
      remaining: "0",
      state: "done",
      variance: "0",
    });
    expect((await read()).totals[0].actual).toBe("-100");
    const match = "/facts/" + fact + "/matches/";
    await fail(match + duplicate, {}, 409);
    await command(match + statement);
    expect(await item(fact)).toMatchObject({
      signedAmount: "0",
      replacedById: statement,
    });
    expect((await read()).totals[0].actual).toBe("-100");
    const otherPlan = await command("/plans", terms);
    await fail(
      "/plans/" + otherPlan + "/fulfilments/" + posted,
      { amount: "0.01", complete: false },
      409,
    );
    await command("/plans/" + otherPlan + "/fulfilments/" + duplicate, {
      amount: "40",
      complete: false,
    });
    expect((await read()).totals[0].actual).toBe("-140");
    await expect(
      billing.transactionsToWallets.create({
        data: { transactionId: fact, walletId: sender, variant: "sender" },
      }),
    ).rejects.toThrow();
    const recipientTransactions = other.path + "/billing-module/transactions";
    expect(await other.read(recipientTransactions)).toEqual({
      count: 0,
      items: [],
      totals: [],
    });
    const income = await other.read<ITransactionResult>(
      recipientTransactions + "/plans",
      "POST",
      {
        ...terms,
        key: "expected",
        direction: "income",
        amount: "40",
      },
    );
    await other.read(
      recipientTransactions +
        "/plans/" +
        income.transactionId +
        "/fulfilments/" +
        posted,
      "POST",
      { key: "received", amount: "40", complete: true },
    );
    const received = await other.read<ITransactionPage>(recipientTransactions);
    expect(received.totals).toEqual([{ currencyId: usd, actual: "40" }]);
    expect(received.items.map((row) => row.id).sort()).toEqual(
      [income.transactionId, posted].sort(),
    );
    expect((await read()).totals[0].actual).toBe("-140");
    expect(await before()).toEqual(snapshot);
    expect(await billing.transaction.availableBalance(sender, usd)).toEqual(
      available,
    );
    expect(await billing.invoice.count()).toBe(invoiceCount);
    expect(await billing.paymentIntent.count()).toBe(intentCount);
  },
);

scenario(
  "requires independent read and create permissions even when the subject owns the plan",
  async ({ subject, session, terms }) => {
    const customer = await session(null);
    const path = customer.path + "/billing-module/transactions";
    const { role, subjectsToRoles } = subject.module;
    const { permission, rolesToPermissions } = role.module;
    async function allow(method: string, route: string) {
      const slug = randomUUID();
      const access = await role.create({ data: { slug, title: slug } });
      const match = await permission.resolveByRoute({
        permission: { type: "HTTP", route, method },
      });
      await rolesToPermissions.create({
        data: { roleId: access.id, permissionId: match.permission!.id },
      });
      return subjectsToRoles.create({
        data: { roleId: access.id, subjectId: customer.id },
      });
    }
    const create = () =>
      customer.request(path + "/plans", "POST", {
        ...terms,
        key: randomUUID(),
      });
    const write = await allow("POST", path + "/plans");
    expect((await create()).ok).toBe(true);
    expect((await customer.request(path)).status).toBe(403);
    const read = await allow("GET", path);
    expect(await customer.read(path)).toMatchObject({ count: 1 });
    await subjectsToRoles.delete({ id: write.id });
    expect((await create()).status).toBe(403);
    expect(await customer.read(path)).toMatchObject({ count: 1 });
    await subjectsToRoles.delete({ id: read.id });
    expect((await customer.request(path)).status).toBe(403);
  },
);

scenario(
  "keeps the original calendar day and sorts events on that day by their exact time",
  async ({ command, terms, read, fail }) => {
    const later = await command("/plans", {
      ...terms,
      eventAt: "2026-12-10T00:15:00.123+03:00",
    });
    const earlier = await command("/plans", {
      ...terms,
      eventAt: "2026-12-10T00:05:00+03:00",
    });
    expect((await read()).items).toMatchObject([
      {
        id: later,
        eventDate: "2026-12-10",
        eventAt: "2026-12-09T21:15:00.123Z",
      },
      {
        id: earlier,
        eventDate: "2026-12-10",
        eventAt: "2026-12-09T21:05:00.000Z",
      },
    ]);
    for (const eventAt of [
      "2026-12-10",
      "2026-12-10T00:15:00",
      "2026-12-10T00:15:00.1234Z",
    ]) {
      await fail("/plans", { ...terms, eventAt }, 400);
    }
    const copy = await command("/plans/" + later + "/copies", {
      eventAt: "2027-01-03T23:50:00-05:00",
    });
    const page = await read();
    expect(page.items.find((row) => row.id === copy)).toMatchObject({
      eventAt: "2027-01-04T04:50:00.000Z",
      eventDate: "2027-01-03",
      originId: later,
    });
  },
);

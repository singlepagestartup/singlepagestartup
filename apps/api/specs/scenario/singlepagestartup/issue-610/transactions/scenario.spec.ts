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
import { workAccounts } from "../../../test-utils/work-accounts";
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
  const { role, subjectsToRoles } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  async function allow(subjectId: string, method: string, route: string) {
    const slug = randomUUID();
    const access = await role.create({ data: { slug, title: slug } });
    const match = await permission.resolveByRoute({
      permission: { type: "HTTP", route, method },
    });
    await rolesToPermissions.create({
      data: { roleId: access.id, permissionId: match.permission!.id },
    });
    return subjectsToRoles.create({
      data: { roleId: access.id, subjectId },
    });
  }
  return {
    allow,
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
    await fail("", { ...terms, state: "posted" }, 400);
    await fail("", { ...terms, state: "planned", allocations: [] }, 400);
    await fail(
      "",
      { ...terms, state: "recorded", senderWalletId: randomUUID() },
      400,
    );
    const plan = { state: "planned", ...terms, key: randomUUID() };
    const planId = await command("", plan);
    expect(await command("", plan)).toBe(planId);
    await fail("", { ...plan, state: "recorded" }, 409);
    await fail("/plans/" + planId + "/complete", {}, 409);
    const fact = {
      ...debit,
      key: randomUUID(),
      allocations: [{ planId, amount: "60", complete: true }],
    };
    const id = await command("", { state: "recorded", ...fact });
    expect(await command("", { state: "recorded", ...fact })).toBe(id);
    await fail("", { state: "recorded", ...fact, amount: "65" }, 409);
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
    expect(
      (await other.request(foreign, "POST", { state: "recorded", ...fact }))
        .status,
    ).toBe(403);
    expect(
      (
        await actor.request(path, "POST", {
          state: "planned",
          ...terms,
          key: "payment",
          provider: "card",
        })
      ).status,
    ).toBe(400);
    await fail(
      "",
      { state: "planned", ...terms, eventAt: "2026-02-29T09:30:00.000Z" },
      400,
    );
    await fail("", { state: "planned", ...terms, amount: "0.000000001" }, 400);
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
    const planId = await command("", { state: "planned", ...terms });
    const copy = await command("/plans/" + planId + "/copies", {
      eventAt: "2027-01-10T09:30:00.000Z",
    });
    const first = { planId, amount: "40", complete: false };
    const second = { planId: copy, amount: "20", complete: false };
    await fail(
      "",
      {
        state: "recorded",
        ...debit,
        allocations: [first, { ...second, amount: "20.01" }],
      },
      409,
    );
    await fail(
      "",
      { state: "recorded", ...debit, currencyId: rub, allocations: [first] },
      400,
    );
    expect((await read()).count).toBe(2);
    expect(await item(copy)).toMatchObject({
      originId: planId,
      remaining: "100",
    });
    const fact = await command("", {
      state: "recorded",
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
      const plan = await rbacModuleSubjectApi.billingModuleTransactionCreate({
        ...own,
        data: {
          ...terms,
          state: "planned",
          direction: "expense",
          key: "travel",
        },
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
    const planId = await command("", { state: "planned", ...terms });
    await command("", {
      state: "recorded",
      ...debit,
      allocations: [{ planId, amount: "60", complete: false }],
    });
    await command("/plans/" + planId + "/cancel");
    expect(await item(planId)).toMatchObject({
      remaining: "0",
      state: "cancelled",
      fulfilled: "60",
    });
    await command("", {
      state: "recorded",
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
    const planId = await command("", { state: "planned", ...terms });
    const fact = await command("", {
      state: "recorded",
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
    const otherPlan = await command("", { state: "planned", ...terms });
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
      recipientTransactions,
      "POST",
      {
        ...terms,
        key: "expected",
        state: "planned",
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
  async ({ subject, session, terms, allow }) => {
    const customer = await session(null);
    const path = customer.path + "/billing-module/transactions";
    const { subjectsToRoles } = subject.module;
    const create = () =>
      customer.request(path, "POST", {
        state: "planned",
        ...terms,
        key: randomUUID(),
      });
    const write = await allow(customer.id, "POST", path);
    expect((await create()).ok).toBe(true);
    const record = () =>
      customer.request(path, "POST", {
        state: "recorded",
        ...terms,
        key: randomUUID(),
      });
    expect((await record()).ok).toBe(true);
    expect((await customer.request(path)).status).toBe(403);
    const read = await allow(customer.id, "GET", path);
    expect(await customer.read(path)).toMatchObject({ count: 2 });
    await subjectsToRoles.delete({ id: write.id });
    expect((await create()).status).toBe(403);
    expect((await record()).status).toBe(403);
    expect(await customer.read(path)).toMatchObject({ count: 2 });
    await subjectsToRoles.delete({ id: read.id });
    expect((await customer.request(path)).status).toBe(403);
  },
);

scenario(
  "sorts instants across offsets and returns the event time in UTC",
  async ({ command, terms, read, fail }) => {
    const later = await command("", {
      state: "planned",
      ...terms,
      eventAt: "2026-12-09T23:15:00.123+01:00",
    });
    const earlier = await command("", {
      state: "planned",
      ...terms,
      eventAt: "2026-12-10T00:05:00+03:00",
    });
    expect((await read()).items).toMatchObject([
      {
        id: later,
        eventAt: "2026-12-09T22:15:00.123Z",
      },
      {
        id: earlier,
        eventAt: "2026-12-09T21:05:00.000Z",
      },
    ]);
    for (const eventAt of [
      "2026-12-10",
      "2026-12-10T00:15:00",
      "2026-12-10T00:15:00.1234Z",
    ]) {
      await fail("", { state: "planned", ...terms, eventAt }, 400);
    }
    const copy = await command("/plans/" + later + "/copies", {
      eventAt: "2027-01-03T23:50:00-05:00",
    });
    const page = await read();
    expect(page.items.find((row) => row.id === copy)).toMatchObject({
      eventAt: "2027-01-04T04:50:00.000Z",
      originId: later,
    });
  },
);

scenario(
  "counts local calendar days for the same instants across midnight and daylight saving time",
  async ({ actor, path, command, read, terms }) => {
    const settle = async (planned: string, paid: string) => {
      const planId = await command("", {
        ...terms,
        state: "planned",
        eventAt: planned,
      });
      await command("", {
        ...terms,
        state: "recorded",
        eventAt: paid,
        allocations: [{ planId, amount: terms.amount, complete: true }],
      });
      return planId;
    };
    const midnight = await settle(
      "2026-12-09T23:55:00+03:00",
      "2026-12-09T21:05:00Z",
    );
    const spring = await settle(
      "2026-03-08T00:00:00-05:00",
      "2026-03-09T00:00:00-04:00",
    );
    const autumn = await settle(
      "2026-11-01T00:00:00-04:00",
      "2026-11-02T00:00:00-05:00",
    );
    const delays = async (query = "") => {
      const { items } = await read(query);
      return [midnight, spring, autumn].map((id) => {
        const plan = items.find((row) => row.id === id);
        return plan && "delayDays" in plan ? plan.delayDays : undefined;
      });
    };
    expect(await delays()).toEqual([0, 1, 1]);
    expect(await delays("?timeZone=Europe%2FMoscow")).toEqual([1, 1, 1]);
    expect(await delays("?timeZone=America%2FNew_York")).toEqual([0, 1, 1]);
    expect(
      (await actor.request(path + "?timeZone=Invalid%2FZone")).status,
    ).toBe(400);
  },
);

async function personalTransfer({
  subject,
  actor,
  other,
  terms,
  usd,
}: Awaited<ReturnType<typeof setup>>) {
  const { ecommerce } = subject.modules;
  const store = await ecommerce.store.create({
    data: { slug: randomUUID() },
  });
  const { open, bank } = await workAccounts(subject, store.id, actor.id);
  const senderWalletId = await open(actor.id);
  const recipientWalletId = await open(other.id);
  const different = await open(other.id);
  const product = await ecommerce.product.create({
    data: { kind: "service", type: "one_off", slug: randomUUID() },
  });
  const offer = await ecommerce.storesToProducts.create({
    data: {
      storeId: bank.id,
      productId: product.id,
      sku: randomUUID(),
      settings: { standalone: true },
    },
  });
  await ecommerce.storesToProducts.bank.publish({
    storeId: bank.id,
    offerId: offer.id,
    currencyId: usd,
    fees: [],
    quoteSeconds: 180,
  });
  const transfer = { senderWalletId, recipientWalletId };
  const plan = {
    ...terms,
    state: "planned",
    transfer,
    amount: "15.20",
    eventAt: "2031-02-01T00:00:00.000Z",
  };
  const path = actor.wallets + "/" + senderWalletId;
  const quote = async (
    planId: string,
    quantity = "15.2",
    destination = recipientWalletId,
    purpose = terms.purpose,
  ) => {
    const { id } = await actor.read<{ id: string }>(
      path + "/transfers/quote",
      "POST",
      {
        recipientWalletId: destination,
        currencyId: usd,
        targetCurrencyId: usd,
        mode: "credit",
        quantity,
        purpose,
      },
    );
    return { planId, quoteId: id, operationKey: randomUUID() };
  };
  const confirm = path + "/transfers/confirm";
  return {
    senderWalletId,
    recipientWalletId,
    different,
    transfer,
    plan,
    quote,
    path,
    confirm,
  };
}

scenario(
  "schedules a personal transfer, then settles only the matching confirmed quote once",
  async (fixture) => {
    const { billing, actor, other, command, fail, read, item, usd } = fixture;
    const {
      senderWalletId,
      recipientWalletId,
      different,
      transfer,
      plan,
      quote,
      path,
      confirm,
    } = await personalTransfer(fixture);
    await fail(
      "",
      { ...plan, transfer: { senderWalletId: different, recipientWalletId } },
      403,
    );
    await fail(
      "",
      {
        ...plan,
        transfer: { senderWalletId, recipientWalletId: randomUUID() },
      },
      400,
    );
    await fail("", { ...plan, state: "recorded" }, 400);
    const planId = await command("", plan);
    const plans = () => read("?state=planned&senderWalletId=" + senderWalletId);
    expect(await plans()).toMatchObject({
      count: 1,
      items: [
        {
          id: planId,
          transfer,
          eventAt: "2031-02-01T00:00:00.000Z",
          remaining: "15.2",
        },
      ],
      totals: [],
    });
    expect(
      await read("?state=planned&senderWalletId=" + different),
    ).toMatchObject({ count: 0 });
    expect(
      await other.read(other.path + "/billing-module/transactions"),
    ).toMatchObject({ count: 0 });
    expect(
      await billing.transactionsToWallets.find({
        params: {
          filters: {
            and: [{ column: "transactionId", method: "eq", value: planId }],
          },
        },
      }),
    ).toEqual([]);
    const copied = await command("/plans/" + planId + "/copies", {
      eventAt: "2031-01-03T00:00:00.000Z",
    });
    expect(
      await read(
        "?state=planned&senderWalletId=" + senderWalletId + "&limit=1",
      ),
    ).toMatchObject({
      count: 2,
      items: [{ id: copied, transfer, eventAt: "2031-01-03T00:00:00.000Z" }],
    });
    await command("/plans/" + copied + "/cancel");
    expect(await actor.read(path + "/history")).toMatchObject({ items: [] });
    await billing.walletsToCurrencies.applyDelta(senderWalletId, usd, "80");
    for (const mismatch of [
      await quote(planId, "16"),
      await quote(planId, "15.2", different),
      await quote(planId, "15.2", recipientWalletId, "Another purpose"),
    ]) {
      expect((await actor.request(confirm, "POST", mismatch)).status).toBe(409);
    }
    expect(await actor.read(path + "/history")).toMatchObject({ items: [] });
    expect(await plans()).toMatchObject({ count: 1 });
    const accepted = await quote(planId);
    const receipt = await actor.read<{ receiptId: string }>(
      confirm,
      "POST",
      accepted,
    );
    expect(await actor.read(confirm, "POST", accepted)).toEqual(receipt);
    await expect(
      billing.transactionsToWallets.create({
        data: {
          transactionId: receipt.receiptId,
          walletId: different,
          variant: "plan-sender",
        },
      }),
    ).rejects.toThrow("entry operation");
    expect(
      (await actor.request(confirm, "POST", await quote(planId))).status,
    ).toBe(409);
    expect(await plans()).toMatchObject({ count: 0 });
    expect(await item(planId)).toMatchObject({
      state: "done",
      remaining: "0",
      fulfilments: [{ transactionId: receipt.receiptId, amount: "15.2" }],
    });
    expect(await actor.read(path + "/history")).toMatchObject({
      items: [{ id: receipt.receiptId, recipientWalletId }],
    });
    expect((await read()).totals).toEqual([
      { currencyId: usd, actual: "-15.2" },
    ]);
    expect(
      await billing.transaction.availableBalance(senderWalletId, usd),
    ).toMatchObject({ available: "64.8" });
    expect(
      await billing.transaction.availableBalance(recipientWalletId, usd),
    ).toMatchObject({ available: "15.2" });
  },
);

scenario(
  "rolls back a transfer when plan fulfilment is revoked after the quote",
  async (fixture) => {
    const { actor, subject, billing, usd, allow, path, command, item } =
      fixture;
    const { senderWalletId, recipientWalletId, plan, quote, confirm } =
      await personalTransfer(fixture);
    await billing.walletsToCurrencies.applyDelta(senderWalletId, usd, "40");
    const planId = await command("", plan);
    const request = await quote(planId);

    // Keep transfer confirmation and statement access, without the user role.
    const { subjectsToRoles } = subject.module;
    const [membership] = await subjectsToRoles.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: actor.id }],
        },
      },
    });
    await allow(actor.id, "POST", confirm);
    await allow(actor.id, "GET", path);
    await subjectsToRoles.delete({ id: membership.id });
    expect((await actor.request(confirm, "POST", request)).status).toBe(403);
    expect(await item(planId)).toMatchObject({
      state: "planned",
      remaining: "15.2",
      fulfilments: [],
    });
    expect(
      await billing.transaction.availableBalance(senderWalletId, usd),
    ).toMatchObject({ available: "40" });
    expect(
      await billing.transaction.availableBalance(recipientWalletId, usd),
    ).toMatchObject({ available: "0" });

    await allow(
      actor.id,
      "POST",
      path + "/plans/" + planId + "/fulfilments/" + randomUUID(),
    );
    const receipt = await actor.read<{ receiptId: string }>(
      confirm,
      "POST",
      request,
    );
    expect(await item(planId)).toMatchObject({
      state: "done",
      fulfilments: [{ transactionId: receipt.receiptId, amount: "15.2" }],
    });
    expect(
      await billing.transaction.availableBalance(senderWalletId, usd),
    ).toMatchObject({ available: "24.8" });
  },
);

for (const close of [false, true]) {
  scenario(
    close
      ? "closes a 20 USD plan at 15 USD without charging the difference"
      : "keeps 5 USD on the original plan, then settles that remainder once",
    async (fixture) => {
      const { billing, actor, command, read, item, usd } = fixture;
      const { senderWalletId, recipientWalletId, plan, quote, confirm } =
        await personalTransfer(fixture);
      await billing.walletsToCurrencies.applyDelta(senderWalletId, usd, "40");
      const planId = await command("", { ...plan, amount: "20" });
      const request = {
        ...(await quote(planId, "15")),
        expectedRemaining: "20",
        ...(close && { complete: true }),
      };
      const submit = (data: object) =>
        actor.read<{ receiptId: string }>(confirm, "POST", data);
      const first = await submit(request);
      expect(await submit(request)).toEqual(first);
      expect(
        (await actor.request(confirm, "POST", { ...request, complete: !close }))
          .status,
      ).toBe(409);
      const open = () =>
        read("?state=planned&senderWalletId=" + senderWalletId);
      expect(await item(planId)).toMatchObject({
        state: close ? "done" : "planned",
        amount: "20",
        remaining: close ? "0" : "5",
        fulfilled: "15",
        variance: "5",
        fulfilments: [{ transactionId: first.receiptId, amount: "15" }],
      });
      expect(await open()).toMatchObject(
        close
          ? { count: 0 }
          : { count: 1, items: [{ id: planId, remaining: "5" }] },
      );
      expect((await read()).totals).toEqual([
        { currencyId: usd, actual: "-15" },
      ]);
      const stale = {
        ...(await quote(planId, "3")),
        expectedRemaining: "20",
        complete: true,
      };
      expect((await actor.request(confirm, "POST", stale)).status).toBe(409);
      expect(
        (await billing.transaction.availableBalance(senderWalletId, usd))
          .available,
      ).toBe("25");
      expect(
        (await billing.transaction.availableBalance(recipientWalletId, usd))
          .available,
      ).toBe("15");
      if (!close) {
        const excess = {
          ...(await quote(planId, "5.01")),
          expectedRemaining: "5",
          complete: true,
        };
        expect((await actor.request(confirm, "POST", excess)).status).toBe(409);
        const second = await submit({
          ...(await quote(planId, "5.00")),
          expectedRemaining: "5",
          complete: false,
        });
        expect(await item(planId)).toMatchObject({
          state: "done",
          remaining: "0",
          fulfilled: "20",
          variance: "0",
          fulfilments: expect.arrayContaining([
            { transactionId: first.receiptId, amount: "15" },
            { transactionId: second.receiptId, amount: "5" },
          ]),
        });
        expect(await open()).toMatchObject({ count: 0 });
        expect((await read()).totals).toEqual([
          { currencyId: usd, actual: "-20" },
        ]);
        expect(
          (await billing.transaction.availableBalance(recipientWalletId, usd))
            .available,
        ).toBe("20");
      }
    },
  );
}

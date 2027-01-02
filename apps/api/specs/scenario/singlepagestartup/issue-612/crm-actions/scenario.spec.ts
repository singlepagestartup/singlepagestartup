/**
 * BDD Suite: independent store CRM actions.
 * Given two owners of one store and separate permissions for staff and payouts
 * When they create an employee, select a wallet or lose access during an edit
 * Then only the authorized changes are visible on the next read.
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
import { Handler as CreateEmployee } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/store/id/employee/create";
import { Handler as SetPayout } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/store/id/employee/id/work-wallet/update";
import { Service as PayoutService } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce-module/store/id/employee/id/work-wallet/update";
import type {
  IStoreEmployeePage,
  IStoreCreateEmployeeResult,
  IStoreEmployeeProfile,
} from "@sps/rbac/models/subject/sdk/model";
import { workAccounts } from "../../../test-utils/work-accounts";
import { walletSessions } from "../../../test-utils/wallet-session";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function setup() {
  const { session, subject } = await walletSessions();
  const first = await session(null);
  const second = await session(null);
  const { ecommerce } = subject.modules;
  const { id: storeId } = await ecommerce.store.create({
    data: { slug: randomUUID() },
  });
  const members = subject.module.subjectsToEcommerceModuleStores;
  const owner = (subjectId: string, ecommerceModuleStoreId = storeId) =>
    members.create({
      data: { subjectId, ecommerceModuleStoreId, variant: "owner" },
    });
  const membership = await owner(first.id);
  await owner(second.id);
  const path = (actor: typeof first, id = storeId) =>
    actor.path + "/ecommerce-module/stores/" + id;
  const employees = (actor: typeof first) => path(actor) + "/employees";
  const employee = { name: "Support", operationKey: randomUUID() };
  const create = async () =>
    (
      await first.read<IStoreCreateEmployeeResult>(employees(first), "POST", {
        data: employee,
      })
    ).data;
  const profile = (id: string) =>
    second.read<IStoreEmployeeProfile>(employees(second) + "/" + id);
  function revokeBeforeWalletLock(id: string) {
    const lock = subject.repository.withWalletLocks.bind(subject.repository);
    jest
      .spyOn(subject.repository, "withWalletLocks")
      .mockImplementationOnce(async (...args) => {
        await members.delete({ id });
        return lock(...args);
      });
  }
  const setPayout = (
    actor: typeof first,
    agentId: string,
    walletId?: string,
    store = storeId,
  ) =>
    actor.request(
      path(actor, store) + "/employees/" + agentId + "/work-wallet",
      "PATCH",
      { data: { walletId } },
    );
  const funnel = () =>
    ecommerce.storesToCrmModuleFunnels.save({
      storeId,
      operationKey: randomUUID(),
      kind: "consultation",
      name: "Support",
      definition: {
        initialStageId: "intake",
        stages: [
          {
            id: "intake",
            name: "Intake",
            actions: [
              {
                id: "advance",
                name: "Advance",
                actors: ["manager"],
                evidence: ["manual"],
                nextStageId: "reply",
              },
            ],
          },
          { id: "reply", name: "Reply", actions: [] },
        ],
      },
    });
  return {
    subject,
    session,
    first,
    second,
    storeId,
    members,
    membership,
    owner,
    path,
    employees,
    employee,
    create,
    profile,
    revokeBeforeWalletLock,
    setPayout,
    funnel,
  };
}

function scenario(
  title: string,
  run: (fixture: Awaited<ReturnType<typeof setup>>) => Promise<void>,
) {
  it(title, async () => {
    const rollback = new Error("Discard CRM fixtures");
    try {
      await withConsistencyTransaction(getDrizzle({}), async () => {
        await run(await setup());
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    } finally {
      jest.restoreAllMocks();
    }
  });
}

scenario(
  "hires once before funding exists and uses that same account for the first payment",
  async ({ subject, storeId, first, create, profile }) => {
    const agent = await create();
    expect((await create()).id).toBe(agent.id);
    const owners = subject.module.subjectsToBillingModuleWallets;
    const accounts = await owners.accessible(agent.id);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ variant: "default", workPayout: true });
    const walletId = accounts[0].billingModuleWalletId;
    const pending = (await profile(agent.id)).workPayout;
    expect(pending?.selectedWalletId).toBe(walletId);
    expect(pending?.bankStoreId).toBeUndefined();
    const { billing, ecommerce } = subject.modules;
    const balances = billing.walletsToCurrencies;
    const currencies = await balances.currencyIdsByWallet([walletId]);
    const codes = (await billing.currency.find())
      .filter((row) => currencies.get(walletId)?.includes(row.id))
      .map((row) => row.slug);
    expect(codes).toEqual(expect.arrayContaining(["rub", "usd"]));
    const { bank, usd } = await workAccounts(subject, storeId, first.id);
    const assignments = ecommerce.storesToBillingModuleWallets;
    expect((await profile(agent.id)).workPayout?.selectedWalletId).toBe(
      walletId,
    );
    expect(await assignments.current({ walletId })).toEqual([]);
    const payment = await subject.workPayment.storePayment({
      storeId,
      orderIds: [],
      recipientId: agent.id,
      currencyId: usd.id,
    });
    expect(payment.workFunding.recipientWalletId).toBe(walletId);
    expect(await assignments.current({ walletId })).toMatchObject([
      { storeId: bank.id, role: "servicing" },
    ]);
    expect(await owners.accessible(agent.id)).toHaveLength(1);
    expect(await balances.total(walletId, usd.id)).toBe("0");
  },
);

scenario(
  "keeps the employee's payout when ownership is revoked while waiting for the wallet",
  async ({
    subject,
    storeId,
    first,
    membership,
    revokeBeforeWalletLock,
    setPayout,
    create,
    profile,
  }) => {
    const agent = await create();
    const { open } = await workAccounts(subject, storeId, first.id);
    const current = await open(agent.id);
    const next = await open(agent.id);
    expect((await setPayout(first, agent.id, current)).status).toBe(200);
    revokeBeforeWalletLock(membership.id);
    expect((await setPayout(first, agent.id, next)).status).toBe(403);
    expect((await profile(agent.id)).workPayout?.selectedWalletId).toBe(
      current,
    );
  },
);

scenario(
  "does not open a payout account for an agent detached while the request waits",
  async ({
    subject,
    storeId,
    first,
    revokeBeforeWalletLock,
    create,
    setPayout,
  }) => {
    const agent = await create();
    await workAccounts(subject, storeId, first.id);
    const [link] = await subject.storeAccess.grants({
      subjectId: agent.id,
      storeId,
    });
    revokeBeforeWalletLock(link.id);
    const response = await setPayout(first, agent.id);
    expect(response.status).toBe(404);
    const payout = await subject.workPayment.agentPayoutOptions(
      storeId,
      agent.id,
    );
    expect(payout?.wallets).toEqual([]);
  },
);

scenario(
  "prevents a newly demoted manager from changing the funnel revision",
  async ({ subject, storeId, first, membership, members, path, funnel }) => {
    const original = await funnel();
    const edit = () =>
      first.request(
        path(first) + "/crm-module/funnels/" + original.id + "/settings",
        "PATCH",
        { data: { expectedRevision: original.revision, name: "Renamed" } },
      );
    const lock = members.lockMemberships.bind(members);
    jest
      .spyOn(members, "lockMemberships")
      .mockImplementationOnce(async (...args) => {
        await members.update({
          id: membership.id,
          data: { variant: "crm-manager" },
        });
        return lock(...args);
      });
    expect((await edit()).status).toBe(403);
    const read = () =>
      subject.modules.ecommerce.storesToCrmModuleFunnels.get(
        storeId,
        original.id,
      );
    expect((await read()).revision).toBe(original.revision);
    await members.update({ id: membership.id, data: { variant: "owner" } });
    expect((await edit()).status).toBe(200);
    expect((await read()).name).toBe("Renamed");
  },
);

scenario(
  "grants creation and payout separately to two owners before dispatch",
  async ({
    subject,
    storeId,
    first,
    second,
    employee,
    create,
    setPayout,
    employees,
    profile,
    path,
    owner,
  }) => {
    const { role, subjectsToRoles } = subject.module;
    const { permission, rolesToPermissions } = role.module;
    async function allow(subjectId: string, method: string, route: string) {
      const slug = randomUUID();
      const grant = await role.create({ data: { slug, title: slug } });
      const match = await permission.resolveByRoute({
        permission: { type: "HTTP", route, method },
      });
      await rolesToPermissions.create({
        data: { roleId: grant.id, permissionId: match.permission!.id },
      });
      await subjectsToRoles.create({ data: { roleId: grant.id, subjectId } });
    }
    await allow(first.id, "POST", employees(first));
    await allow(
      second.id,
      "PATCH",
      employees(second) + "/" + randomUUID() + "/work-wallet",
    );
    const post = jest.spyOn(CreateEmployee.prototype, "execute");
    const patch = jest.spyOn(SetPayout.prototype, "execute");
    expect(
      (await second.request(employees(second), "POST", { data: employee }))
        .status,
    ).toBe(403);
    expect(post).not.toHaveBeenCalled();
    const host = "http://crm.test";
    const fetch = globalThis.fetch;
    jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      );
      if (url.origin !== host) {
        return fetch(input, init);
      }
      const actor = url.pathname.startsWith(first.path + "/") ? first : second;
      return actor.request(
        url.pathname,
        init?.method,
        JSON.parse(String(init?.body)),
      );
    });
    const result =
      await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdEmployeeCreate({
        id: first.id,
        host,
        data: { storeId, ...employee },
      });
    const agent = result.data;
    expect(post).toHaveBeenCalledTimes(1);
    expect((await create()).id).toBe(agent.id);
    const { open, storeWallet } = await workAccounts(
      subject,
      storeId,
      first.id,
    );
    const selected = await open(agent.id);
    const other = await open(agent.id);
    const payout = "/employees/" + agent.id + "/work-wallet";
    expect((await setPayout(first, agent.id, other)).status).toBe(403);
    expect(patch).not.toHaveBeenCalled();
    expect(
      (await profile(agent.id)).workPayout?.selectedWalletId,
    ).toBeUndefined();
    const saved =
      await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate(
        {
          id: second.id,
          host,
          data: { storeId, subjectId: agent.id, walletId: selected },
        },
      );
    expect(saved.data.walletId).toBe(selected);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      host + employees(first),
      expect.objectContaining({ method: "POST" }),
    );
    expect(globalThis.fetch).toHaveBeenCalledWith(
      host + path(second) + payout,
      expect.objectContaining({ method: "PATCH" }),
    );
    const foreign = await subject.modules.ecommerce.store.create({
      data: { slug: randomUUID() },
    });
    expect((await setPayout(second, agent.id, other, foreign.id)).status).toBe(
      403,
    );
    await owner(second.id, foreign.id);
    expect((await setPayout(second, agent.id, other, foreign.id)).status).toBe(
      404,
    );
    expect((await setPayout(second, agent.id, storeWallet)).status).toBe(400);
    expect((await profile(agent.id)).workPayout?.selectedWalletId).toBe(
      selected,
    );
    const data = {
      ...employee,
      operationKey: randomUUID(),
      kind: "set-employee-work-wallet",
    };
    expect(
      (await first.request(employees(first), "POST", { data })).status,
    ).toBe(422);
    expect([403, 404]).toContain(
      (
        await first.request(
          first.path + "/crm-module/workspace/command",
          "POST",
          {
            data: {
              kind: "create-employee",
              employee: { ...employee, operationKey: randomUUID(), storeId },
            },
          },
        )
      ).status,
    );
    expect((await first.read<IStoreEmployeePage>(employees(first))).total).toBe(
      1,
    );
  },
);

scenario(
  "inherits employee creation and task transitions when Startup restricts payouts",
  async ({
    subject,
    session,
    storeId,
    first,
    second,
    create,
    setPayout,
    path,
    owner,
    funnel,
    members,
    membership,
  }) => {
    class RestrictedPayout extends PayoutService {
      protected override async authorize(
        actorId: string,
        store: string,
        employeeId: string,
      ) {
        await super.authorize(actorId, store, employeeId);
        if (actorId === first.id) {
          throw new Error("Permission error. Payout manager required");
        }
      }
    }
    jest
      .spyOn(
        subject,
        "ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate",
        "get",
      )
      .mockReturnValue(new RestrictedPayout(subject));
    const agent = await create();
    await workAccounts(subject, storeId, first.id);
    expect((await setPayout(first, agent.id)).status).toBe(403);
    expect((await setPayout(second, agent.id)).status).toBe(200);
    const customer = await session(null);
    const { task } = subject.modules.crm;
    const original = await task.open({
      storeId,
      funnelId: (await funnel()).id,
      actorId: customer.id,
      customerId: customer.id,
      operationKey: randomUUID(),
    });
    const scope = { storeId, taskId: original.id };
    const data = {
      operationKey: randomUUID(),
      expectedRevision: original.revision,
      actionId: "advance",
      reason: "Ready for reply",
    };
    const advance = (store = storeId) =>
      first.request(
        path(first, store) +
          "/crm-module/tasks/" +
          original.id +
          "/transitions",
        "POST",
        { data },
      );
    const foreign = await subject.modules.ecommerce.store.create({
      data: { slug: randomUUID() },
    });
    await owner(first.id, foreign.id);
    expect((await advance(foreign.id)).status).toBe(404);
    await members.update({
      id: membership.id,
      data: { variant: "crm-worker" },
    });
    expect((await advance()).status).toBe(403);
    await members.update({
      id: membership.id,
      data: { variant: "crm-manager" },
    });
    expect((await advance()).status).toBe(200);
    expect((await task.get(scope)).stageId).toBe("reply");
    const events = await task.history(scope);
    expect((await advance()).status).toBe(200);
    expect((await task.history(scope)).items).toEqual(events.items);
  },
);

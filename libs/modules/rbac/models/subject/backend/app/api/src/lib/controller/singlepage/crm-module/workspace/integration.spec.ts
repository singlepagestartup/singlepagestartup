/**
 * BDD Suite: finding stores and employees in the CRM workspace
 * Given different grants for the same caller in two stores
 * When a signed-in user opens the directory or a profile
 * Then each response uses the exact store, task participation and role.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { Handler } from "./index";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

type Subject = ReturnType<typeof configureSubjectRecordAccess>;
function directory(subject: Subject, actorId: string) {
  const app = new Hono<{ Variables: { signedInSubjectId: string } }>();
  for (const name of ["employee", "stores"] as const) {
    const handler = new Handler(subject.crmWorkspace, name);
    app.get("/" + name, (c) => {
      c.set("signedInSubjectId", actorId);
      return handler.execute(c);
    });
  }
  return {
    employee: async (storeId: string, subjectId: string) =>
      app.request("/employee?" + new URLSearchParams({ storeId, subjectId })),
    stores: async (storeSlug?: string) => {
      const response = await app.request(
        "/stores" + (storeSlug ? "?" + new URLSearchParams({ storeSlug }) : ""),
      );
      expect(response.status).toBe(200);
      const { data } = (await response.json()) as {
        data: { id: string; slug: string }[];
      };
      return data;
    },
  };
}

async function scenario(
  run: (
    subject: Subject,
    assembly: ReturnType<typeof createAppAssembly>,
  ) => Promise<void>,
) {
  const rollback = new Error("Discard CRM fixtures");
  const assembly = createAppAssembly();
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await run(configureSubjectRecordAccess(assembly), assembly);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.restoreAllMocks();
  }
}

it("lets an administrator open a store beyond the first 100 without gaining wallet access", () =>
  scenario(async (subject) => {
    const admin = await subject.create({ data: {} });
    jest
      .spyOn(subject, "isAdmin")
      .mockImplementation(async (id) => id === admin.id);
    const stores = await subject.repository.db
      .insert(Store)
      .values(
        Array.from({ length: 101 }, (_, index) => ({
          slug: "store-" + randomUUID(),
          adminTitle: "Store " + index,
        })),
      )
      .returning();
    const client = directory(subject, admin.id);
    const list = await client.stores();
    expect(list).toHaveLength(100);
    expect(list[0]).toMatchObject({
      productCount: expect.any(Number),
      employeeCount: expect.any(Number),
      canViewStoreWallets: false,
    });
    const hidden = stores.find(
      (store) => !list.some((row) => row.id === store.id),
    )!;
    await expect(client.stores(hidden.slug)).resolves.toMatchObject([
      {
        id: hidden.id,
        slug: hidden.slug,
        title: hidden.adminTitle,
        canManageTasks: true,
        canManageCatalog: true,
        canManageEmployees: true,
        canManageProviderSettings: false,
        canViewStoreWallets: false,
        canReadCosts: true,
      },
    ]);
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: admin.id,
        ecommerceModuleStoreId: hidden.id,
        variant: "owner",
      },
    });
    await expect(client.stores(hidden.slug)).resolves.toMatchObject([
      { id: hidden.id, canViewStoreWallets: true },
    ]);
  }));

it("keeps worker, finance and owner rights scoped to the requested store and caller", () =>
  scenario(async (subject) => {
    const worker = await subject.create({ data: {} });
    const finance = await subject.create({ data: {} });
    const first = await subject.modules.ecommerce.store.create({ data: {} });
    const second = await subject.modules.ecommerce.store.create({ data: {} });
    const grants = subject.module.subjectsToEcommerceModuleStores;
    for (const [actor, store, variant] of [
      [worker, first, "crm-worker"],
      [finance, first, "crm-manager-finance"],
      [worker, second, "owner"],
    ] as const) {
      await grants.create({
        data: {
          subjectId: actor.id,
          ecommerceModuleStoreId: store.id,
          variant,
        },
      });
    }
    const client = directory(subject, worker.id);
    await expect(client.stores(first.slug)).resolves.toEqual([]);
    await expect(
      directory(subject, finance.id).stores(first.slug),
    ).resolves.toMatchObject([
      {
        id: first.id,
        slug: first.slug,
        canReadCosts: true,
        canManageEmployees: false,
        canManageProviderSettings: false,
        canViewStoreWallets: false,
      },
    ]);
    await expect(client.stores(second.slug)).resolves.toMatchObject([
      {
        id: second.id,
        canManageProviderSettings: true,
        canViewStoreWallets: true,
      },
    ]);
    await expect(client.stores(first.slug + "-missing")).resolves.toEqual([]);
  }));

it("separates reading an employee, training them and seeing a customer's personal assistant", () =>
  scenario(async (subject, assembly) => {
    const { ecommerce, social, crm } = subject.modules;
    const store = await ecommerce.store.create({ data: {} });
    const other = await ecommerce.store.create({ data: {} });
    const create = (variant = "default") =>
      subject.create({ data: { variant } });
    const owner = await create(),
      manager = await create(),
      worker = await create(),
      customer = await create();
    const agent = await create("agent"),
      foreign = await create("agent"),
      assistant = await create("agent");
    const grants = subject.module.subjectsToEcommerceModuleStores;
    for (const [actor, shop, variant] of [
      [owner, store, "owner"],
      [manager, store, "crm-manager"],
      [worker, store, "crm-worker"],
      [agent, store, "crm-agent"],
      [foreign, other, "crm-agent"],
    ] as const) {
      await grants.create({
        data: { subjectId: actor.id, ecommerceModuleStoreId: shop.id, variant },
      });
    }
    for (const actor of [agent, foreign]) {
      const profile = await social.profile.create({
        data: { variant: "artificial-intelligence", title: { ru: "Редактор" } },
      });
      await subject.module.subjectsToSocialModuleProfiles.create({
        data: {
          subjectId: actor.id,
          socialModuleProfileId: profile.id,
          variant: "default",
        },
      });
    }
    const read = async (actor: string, person: string, status = 200) => {
      const response = await directory(subject, actor).employee(
        store.id,
        person,
      );
      expect(response.status).toBe(status);
      if (status === 200)
        return ((await response.json()) as { data: unknown }).data;
      expect(await response.text()).not.toContain("Редактор");
      return undefined;
    };
    await expect(read(owner.id, agent.id)).resolves.toMatchObject({
      id: agent.id,
      kind: "ai",
      name: "Редактор",
      canTrain: true,
    });
    await expect(read(manager.id, agent.id)).resolves.toMatchObject({
      id: agent.id,
      canTrain: false,
    });
    await read(manager.id, foreign.id, 404);
    await expect(read(worker.id, worker.id)).resolves.toMatchObject({
      id: worker.id,
      name: worker.slug,
      kind: "human",
      canTrain: false,
    });
    await read(worker.id, agent.id, 403);
    await grants.bindAssistant({
      subjectId: assistant.id,
      customerSubjectId: customer.id,
      ecommerceModuleStoreId: store.id,
    });
    await read(manager.id, assistant.id, 404);
    const funnel = await createStoreFunnels(assembly).save({
      storeId: store.id,
      kind: "consultation",
      name: "Questions",
      operationKey: randomUUID(),
      definition: {
        initialStageId: "work",
        stages: [
          {
            id: "work",
            name: "Work",
            actions: [],
            defaultAssigneeSubjectId: assistant.id,
          },
        ],
      },
    });
    const open = async (customerId: string) => {
      const task = await crm.task.open({
        storeId: store.id,
        funnelId: funnel.id,
        actorId: customerId,
        customerId,
        operationKey: randomUUID(),
      });
      const assigned = await crm.task.assign({
        storeId: store.id,
        taskId: task.id,
        actorId: manager.id,
        assigneeId: assistant.id,
        assigneeKind: "ai",
        expectedRevision: task.revision,
        operationKey: randomUUID(),
      });
      expect(assigned).toMatchObject({ customerId, assigneeId: assistant.id });
    };
    await open(worker.id);
    await read(manager.id, assistant.id, 404);
    await open(customer.id);
    await expect(read(manager.id, assistant.id)).resolves.toMatchObject({
      id: assistant.id,
      name: "Личный ассистент",
      kind: "ai",
      canTrain: false,
    });
  }));
